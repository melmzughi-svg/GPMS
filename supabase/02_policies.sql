-- GPMS access rules, audit trail and rule functions. Implements the permissions matrix of UOT-ENG-GP-SRS-02, Section 6.
-- Principle: the database refuses what the interface would hide (NFR-10). Clients use the "authenticated" role only.
create schema if not exists app;

-- ---------- helpers (security definer: they read role tables that users may not read directly) ----------
create or replace function app.has_role(p_role text, p_dept uuid default null) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from role_assignments r where r.user_id = auth.uid() and r.role = p_role
    and (p_dept is null or r.department_id is null or r.department_id = p_dept)
    and current_date >= r.valid_from and (r.valid_to is null or current_date <= r.valid_to)); $$;
create or replace function app.project_roles(p_project uuid) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x.role), '{}') from (
    select case when m.is_leader then 'leader' else 'student' end as role from project_members m where m.project_id = p_project and m.user_id = auth.uid()
    union all select s.kind from supervisions s where s.project_id = p_project and s.user_id = auth.uid()
    union all select r.role from role_assignments r join projects p on p.id = p_project
      where r.user_id = auth.uid() and r.role in ('coordinator', 'hod') and r.department_id = p.department_id and (r.valid_to is null or current_date <= r.valid_to)
    union all select 'quality' from role_assignments r join projects p on p.id = p_project where r.user_id = auth.uid() and r.role = 'quality' and not p.confidential
    union all select case cm.role when 'external' then 'external' else 'committee' end from committees c join committee_members cm on cm.committee_id = c.id
      where c.project_id = p_project and cm.user_id = auth.uid() and not cm.conflict_declared
    union all select 'chair' from committees c join committee_members cm on cm.committee_id = c.id
      where c.project_id = p_project and cm.user_id = auth.uid() and cm.role = 'chair' and not cm.conflict_declared) x; $$;
create or replace function app.can_see(p_project uuid) returns boolean language sql stable as $$ select cardinality(app.project_roles(p_project)) > 0; $$;
create or replace function app.is_on(p_project uuid, variadic p_roles text[]) returns boolean language sql stable as $$ select app.project_roles(p_project) && p_roles; $$;
create or replace function app.setting(p_key text) returns numeric language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::numeric from settings where scope = 'faculty' and key = p_key; $$;

-- ---------- audit trail: every change is written by trigger; the log itself cannot be changed ----------
create or replace function app.audit() returns trigger language plpgsql security definer set search_path = public as $$
declare k text;
begin
  k := coalesce(to_jsonb(coalesce(new, old)) ->> 'id', to_jsonb(coalesce(new, old)) ->> 'project_id');
  insert into audit_log (user_id, role, table_name, row_id, action, old_values, new_values)
  values (auth.uid(), current_setting('request.jwt.claim.role', true), tg_table_name, k, tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create or replace function app.no_change() returns trigger language plpgsql as $$ begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_log_immutable before update or delete or truncate on audit_log for each statement execute function app.no_change();

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'audit_log' loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function app.audit()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
  alter table audit_log enable row level security;
end $$;

-- ---------- rule triggers ----------
-- Supervisor load limit (FR-15): refused unless an approved exception exists for the project.
create or replace function app.check_load() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int := coalesce(app.setting('loadLimit'), 5);
begin
  if new.kind <> 'supervisor' then return new; end if;
  select count(*) into n from supervisions s join projects p on p.id = s.project_id where s.user_id = new.user_id and s.kind = 'supervisor' and p.current_stage < 12;
  if n >= lim and not exists (select 1 from exceptions e where e.project_id = new.project_id and e.kind = 'load_limit' and e.decision = 'approved') then
    raise exception 'load_limit: supervisor already has % projects (limit %)', n, lim using errcode = 'P0001';
  end if; return new;
end $$;
create trigger supervision_load before insert on supervisions for each row execute function app.check_load();

-- A submitted score is locked (FR-54); a signed logbook entry is locked (FR-94).
create or replace function app.lock_submitted() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'rubric_scores' and old.state = 'submitted' then raise exception 'score_locked' using errcode = 'P0001'; end if;
  if tg_table_name = 'logbook_entries' and old.state = 'signed' then raise exception 'logbook_signed' using errcode = 'P0001'; end if;
  return coalesce(new, old);
end $$;
create trigger score_lock before update or delete on rubric_scores for each row execute function app.lock_submitted();
create trigger logbook_lock before update or delete on logbook_entries for each row execute function app.lock_submitted();

-- Committee members cannot be the supervisor or a team member (FR-52).
create or replace function app.check_committee_member() returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid; begin
  select project_id into pid from committees where id = new.committee_id;
  if exists (select 1 from supervisions where project_id = pid and user_id = new.user_id) or exists (select 1 from project_members where project_id = pid and user_id = new.user_id) then
    raise exception 'conflict_of_interest' using errcode = 'P0001'; end if; return new;
end $$;
create trigger committee_member_check before insert on committee_members for each row execute function app.check_committee_member();

-- The only way to record a gate decision. It checks role, checklist, special rules, then moves the project (FR-02 to FR-05).
create or replace function public.record_gate_decision(p_project uuid, p_decision text, p_comments text default '', p_minute text default '', p_results jsonb default '[]')
returns uuid language plpgsql security definer set search_path = public as $$
declare pr projects; ps project_stages; sd stage_definitions; need_role text; gid uuid; approving boolean := p_decision in ('approved', 'conditions'); missing int; sim similarity_reports;
begin
  select * into pr from projects where id = p_project for update;
  select * into ps from project_stages where project_id = p_project and stage_no = pr.current_stage;
  select * into sd from stage_definitions where stage_no = pr.current_stage;
  need_role := case ps.state when 'submitted' then coalesce(sd.endorser_role, sd.approver_role) when 'endorsed' then sd.approver_role end;
  if need_role is null then raise exception 'nothing_to_review' using errcode = 'P0001'; end if;
  if not app.is_on(p_project, need_role) then raise exception 'forbidden: % required', need_role using errcode = '42501'; end if;
  if p_decision not in ('approved', 'conditions', 'returned', 'rejected') then raise exception 'bad_decision' using errcode = 'P0001'; end if;
  if approving then
    select count(*) into missing from checklist_items i join checklists c on c.id = i.checklist_id
      where c.stage_no = pr.current_stage and c.state = 'approved' and i.mandatory and (c.department_id is null or c.department_id = pr.department_id)
      and not exists (select 1 from jsonb_array_elements(p_results) r where (r ->> 'item')::uuid = i.id and r ->> 'result' in ('pass', 'na'));
    if missing > 0 then raise exception 'checklist_incomplete: % items', missing using errcode = 'P0001'; end if;
    if pr.current_stage = 1 and length(trim(p_minute)) = 0 then raise exception 'minute_required' using errcode = 'P0001'; end if;
    if pr.current_stage = 4 and pr.ethics_controlled and not exists (select 1 from ethics_approvals e where e.project_id = p_project and e.verified_by is not null) then
      raise exception 'ethics_missing' using errcode = 'P0001'; end if;
    if pr.current_stage = 8 then
      select * into sim from similarity_reports where project_id = p_project order by checked_on desc limit 1;
      if sim.id is null then raise exception 'similarity_missing' using errcode = 'P0001'; end if;
      if (sim.overall_pct > app.setting('simOverall') or coalesce(sim.single_source_pct, 0) > app.setting('simSingle')) and length(trim(coalesce(sim.supervisor_judgment, ''))) = 0 then
        raise exception 'judgment_required' using errcode = 'P0001'; end if;
      if exists (select 1 from project_members m where m.project_id = p_project and (select count(distinct d.kind) from declarations d where d.project_id = p_project and d.user_id = m.user_id) < 2) then
        raise exception 'declarations_missing' using errcode = 'P0001'; end if;
    end if;
    if pr.current_stage = 11 and exists (select 1 from corrections c where c.project_id = p_project and c.verified_at is null) then raise exception 'corrections_open' using errcode = 'P0001'; end if;
    if p_decision = 'conditions' and length(trim(p_comments)) = 0 then raise exception 'conditions_need_comment' using errcode = 'P0001'; end if;
  elsif length(trim(p_comments)) = 0 then raise exception 'comment_required' using errcode = 'P0001'; end if;

  insert into gate_decisions (project_stage_id, decision, comments, council_minute_no, decided_by, decided_role, file_hashes)
  values (ps.id, case when approving and sd.endorser_role is not null and ps.state = 'submitted' then 'endorsed' else p_decision end, p_comments, nullif(p_minute, ''), auth.uid(), need_role,
    coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'version', v.version_no, 'sha256', v.sha256)) from documents d join document_versions v on v.document_id = d.id
      where d.project_id = p_project and d.stage_no = pr.current_stage and v.version_no = (select max(version_no) from document_versions where document_id = d.id)), '[]'))
  returning id into gid;
  insert into checklist_results (gate_decision_id, checklist_item_id, result, note)
    select gid, (r ->> 'item')::uuid, r ->> 'result', r ->> 'note' from jsonb_array_elements(p_results) r;

  if approving and sd.endorser_role is not null and ps.state = 'submitted' then update project_stages set state = 'endorsed' where id = ps.id;
  elsif approving then
    update project_stages set state = 'approved', closed_at = now() where id = ps.id;
    if pr.current_stage = 11 then update grades set released_at = now() where project_id = p_project and released_at is null; end if;
    if pr.current_stage < 12 then
      update project_stages set state = 'open', opened_at = now(), due_date = coalesce(due_date, (select due_date from stage_deadlines where department_id = pr.department_id and academic_year_id = pr.academic_year_id and stage_no = pr.current_stage + 1), current_date + 28)
        where project_id = p_project and stage_no = pr.current_stage + 1;
      update projects set current_stage = current_stage + 1, progress_pct = (select coalesce(sum(d.weight_pct), 0) from project_stages s join stage_definitions d using (stage_no) where s.project_id = p_project and s.state = 'approved') where id = p_project;
    end if;
  elsif p_decision = 'returned' then update project_stages set state = 'open', revision_cycles = revision_cycles + 1 where id = ps.id;
  else update project_stages set state = 'rejected' where id = ps.id; end if;
  return gid;
end $$;

-- Daily status job (FR-96, FR-98, FR-99): scheduled with pg_cron at 05:00 UTC (07:00 in Tripoli).
create or replace function public.run_daily_status() returns int language plpgsql security definer set search_path = public as $$
declare r record; s text; late int; n int := 0; amber int := coalesce(app.setting('amberDays'), 7); red int := coalesce(app.setting('redDays'), 14);
begin
  for r in select p.id, p.status, p.department_id, st.due_date, st.state from projects p join project_stages st on st.project_id = p.id and st.stage_no = p.current_stage where p.current_stage < 12 loop
    late := greatest(0, current_date - coalesce(r.due_date, current_date)); if r.state = 'approved' then late := 0; end if;
    s := case when late > red then 'red' when late > amber then 'amber'
      when not exists (select 1 from logbook_entries l where l.project_id = r.id and l.created_at > now() - interval '14 days') and exists (select 1 from projects where id = r.id and current_stage between 2 and 9) then 'amber' else 'green' end;
    if s <> r.status then
      update projects set status = s where id = r.id; n := n + 1;
      if s <> 'green' then
        insert into escalations (project_id, level, reason, notified_user_id)
          select r.id, case when late > 30 then 'council' else s end, 'late ' || late || ' days', ra.user_id from role_assignments ra
          where ra.department_id = r.department_id and ra.role = case s when 'red' then 'hod' else 'coordinator' end;
      end if;
    end if;
  end loop; return n;
end $$;

-- Aggregated indicators for the Dean and Quality Office: no project rows are exposed (FR-92).
create or replace function public.kpi_by_department() returns table (department text, projects bigint, green bigint, amber bigint, red bigint, mean_similarity numeric, industry_pct numeric)
language sql stable security definer set search_path = public as $$
  select d.code, count(p.id), count(*) filter (where p.status = 'green'), count(*) filter (where p.status = 'amber'), count(*) filter (where p.status = 'red'),
    round(avg(s.overall_pct), 1), round(100.0 * count(*) filter (where t.source = 'industry') / nullif(count(p.id), 0), 0)
  from departments d left join projects p on p.department_id = d.id left join title_proposals t on t.id = p.title_proposal_id
    left join lateral (select overall_pct from similarity_reports where project_id = p.id order by checked_on desc limit 1) s on true
  where app.has_role('dean') or app.has_role('quality') or app.has_role('hod', d.id) or app.has_role('coordinator', d.id) group by d.code; $$;

-- ---------- row-level security policies ----------
-- Reference tables: every signed-in user may read; only the Quality Office or admin may change (settings need council reference).
do $$ declare t text; begin
  foreach t in array array['departments', 'academic_years', 'stage_definitions', 'stage_deadlines', 'checklists', 'checklist_items', 'controlled_documents', 'rubrics', 'rubric_criteria', 'settings'] loop
    execute format('create policy read_all on %I for select to authenticated using (true)', t);
    execute format('create policy manage on %I for all to authenticated using (app.has_role(''quality'') or app.has_role(''admin'')) with check (app.has_role(''quality'') or app.has_role(''admin''))', t);
  end loop;
end $$;
create policy users_read on users for select to authenticated using (true);
create policy users_self on users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy users_admin on users for all to authenticated using (app.has_role('admin')) with check (app.has_role('admin'));
create policy roles_read on role_assignments for select to authenticated using (user_id = auth.uid() or app.has_role('admin') or app.has_role('coordinator', department_id) or app.has_role('hod', department_id));
create policy roles_admin on role_assignments for all to authenticated using (app.has_role('admin')) with check (app.has_role('admin'));

create policy titles_read on title_proposals for select to authenticated using (state in ('bank', 'assigned') or proposed_by = auth.uid() or app.has_role('coordinator', department_id) or app.has_role('hod', department_id));
create policy titles_propose on title_proposals for insert to authenticated with check (proposed_by = auth.uid() and state = 'submitted');
create policy titles_screen on title_proposals for update to authenticated using (app.has_role('coordinator', department_id) or app.has_role('hod', department_id))
  with check ((state <> 'bank' and app.has_role('coordinator', department_id)) or app.has_role('hod', department_id));

create policy projects_read on projects for select to authenticated using (app.can_see(id));
create policy projects_write on projects for all to authenticated using (app.has_role('coordinator', department_id)) with check (app.has_role('coordinator', department_id));

-- Project-scoped tables: read if the user has any role on the project. The system admin and the Dean have none.
do $$ declare t text; begin
  foreach t in array array['project_members', 'supervisions', 'change_requests', 'exceptions', 'project_stages', 'documents', 'comments', 'logbook_entries', 'meetings', 'tasks', 'risks',
    'references_library', 'test_records', 'ethics_approvals', 'similarity_reports', 'declarations', 'committees', 'defense_slots', 'corrections', 'archive_records', 'papers', 'escalations'] loop
    execute format('create policy read_project on %I for select to authenticated using (app.can_see(project_id))', t);
  end loop;
  -- written by the team (and the supervisor where the process allows it)
  foreach t in array array['documents', 'tasks', 'risks', 'references_library', 'test_records', 'meetings', 'similarity_reports', 'ethics_approvals', 'papers'] loop
    execute format('create policy team_insert on %I for insert to authenticated with check (app.is_on(project_id, ''leader'', ''student'', ''supervisor''))', t);
    execute format('create policy team_update on %I for update to authenticated using (app.is_on(project_id, ''leader'', ''student'', ''supervisor'')) with check (app.is_on(project_id, ''leader'', ''student'', ''supervisor''))', t);
  end loop;
  -- written by the coordinator
  foreach t in array array['project_members', 'supervisions', 'project_stages', 'committees', 'defense_slots', 'exceptions'] loop
    execute format('create policy coordinator_write on %I for all to authenticated using (app.is_on(project_id, ''coordinator'', ''hod'')) with check (app.is_on(project_id, ''coordinator'', ''hod''))', t);
  end loop;
end $$;
create policy ethics_verify on ethics_approvals for update to authenticated using (app.is_on(project_id, 'coordinator')) with check (app.is_on(project_id, 'coordinator'));
create policy stage_submit on project_stages for update to authenticated using (app.is_on(project_id, 'leader', 'student') and state = 'open') with check (state = 'submitted');
create policy cr_insert on change_requests for insert to authenticated with check (requested_by = auth.uid() and app.is_on(project_id, 'leader', 'student', 'supervisor'));
create policy cr_decide on change_requests for update to authenticated using (app.is_on(project_id, 'coordinator', 'hod')) with check (app.is_on(project_id, 'coordinator', 'hod'));
create policy comment_insert on comments for insert to authenticated with check (author_id = auth.uid() and app.is_on(project_id, 'leader', 'student', 'supervisor', 'cosupervisor', 'coordinator', 'committee', 'external', 'hod'));
create policy logbook_insert on logbook_entries for insert to authenticated with check (author_id = auth.uid() and app.is_on(project_id, 'leader', 'student') and state in ('draft', 'submitted'));
create policy logbook_sign on logbook_entries for update to authenticated using (app.is_on(project_id, 'supervisor') and state = 'submitted') with check (state in ('signed', 'returned') and signed_by = auth.uid());
create policy declaration_sign on declarations for insert to authenticated with check (user_id = auth.uid() and app.is_on(project_id, 'leader', 'student'));
create policy corrections_write on corrections for all to authenticated using (app.is_on(project_id, 'chair', 'supervisor')) with check (app.is_on(project_id, 'chair', 'supervisor'));
create policy archive_write on archive_records for all to authenticated using (app.is_on(project_id, 'leader', 'student', 'coordinator')) with check (app.is_on(project_id, 'leader', 'student', 'coordinator'));
create policy escalation_ack on escalations for update to authenticated using (notified_user_id = auth.uid()) with check (notified_user_id = auth.uid());

-- Child tables without a project_id column
create policy dv_read on document_versions for select to authenticated using (exists (select 1 from documents d where d.id = document_id and app.can_see(d.project_id)));
create policy dv_insert on document_versions for insert to authenticated with check (uploaded_by = auth.uid() and exists (select 1 from documents d where d.id = document_id and app.is_on(d.project_id, 'leader', 'student', 'supervisor')));
create policy gd_read on gate_decisions for select to authenticated using (exists (select 1 from project_stages s where s.id = project_stage_id and app.can_see(s.project_id)));
create policy cr_read on checklist_results for select to authenticated using (exists (select 1 from gate_decisions g join project_stages s on s.id = g.project_stage_id where g.id = gate_decision_id and app.can_see(s.project_id)));
create policy ai_read on action_items for select to authenticated using (exists (select 1 from meetings m where m.id = meeting_id and app.can_see(m.project_id)));
create policy ai_write on action_items for all to authenticated using (exists (select 1 from meetings m where m.id = meeting_id and app.is_on(m.project_id, 'leader', 'student', 'supervisor'))) with check (exists (select 1 from meetings m where m.id = meeting_id and app.is_on(m.project_id, 'leader', 'student', 'supervisor')));
create policy cm_read on committee_members for select to authenticated using (exists (select 1 from committees c where c.id = committee_id and app.can_see(c.project_id)));
create policy cm_write on committee_members for all to authenticated using (exists (select 1 from committees c where c.id = committee_id and app.is_on(c.project_id, 'coordinator', 'hod'))) with check (exists (select 1 from committees c where c.id = committee_id and app.is_on(c.project_id, 'coordinator', 'hod')));
create policy cm_conflict on committee_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and conflict_declared);
create policy pa_read on paper_authors for select to authenticated using (exists (select 1 from papers p where p.id = paper_id and app.can_see(p.project_id)));
create policy pa_write on paper_authors for all to authenticated using (exists (select 1 from papers p where p.id = paper_id and app.is_on(p.project_id, 'supervisor', 'leader'))) with check (exists (select 1 from papers p where p.id = paper_id and app.is_on(p.project_id, 'supervisor', 'leader')));
create policy pa_agree on paper_authors for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy pe_read on paper_events for select to authenticated using (exists (select 1 from papers p where p.id = paper_id and app.can_see(p.project_id)));
create policy pe_write on paper_events for insert to authenticated with check (exists (select 1 from papers p where p.id = paper_id and app.is_on(p.project_id, 'supervisor')));

-- Blind scoring (FR-54): an assessor sees only their own scores until every member and the supervisor have submitted.
create or replace function app.scores_open(p_project uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from committees c join committee_members m on m.committee_id = c.id where c.project_id = p_project and not m.conflict_declared
      and not exists (select 1 from rubric_scores s where s.project_id = p_project and s.assessor_id = m.user_id and s.state = 'submitted'))
    and exists (select 1 from rubric_scores s join supervisions v on v.project_id = s.project_id and v.user_id = s.assessor_id and v.kind = 'supervisor' where s.project_id = p_project and s.state = 'submitted'); $$;
create policy scores_read on rubric_scores for select to authenticated using (assessor_id = auth.uid() or (app.scores_open(project_id) and app.is_on(project_id, 'supervisor', 'committee', 'external', 'chair', 'coordinator', 'hod', 'quality')));
create policy scores_write on rubric_scores for insert to authenticated with check (assessor_id = auth.uid() and app.is_on(project_id, 'supervisor', 'committee', 'external'));
create policy scores_update on rubric_scores for update to authenticated using (assessor_id = auth.uid()) with check (assessor_id = auth.uid());
-- Grades: staff on the project always; a student sees only their own grade and only after release (FR-77).
create policy grades_read on grades for select to authenticated using ((student_id = auth.uid() and released_at is not null) or app.is_on(project_id, 'supervisor', 'committee', 'external', 'chair', 'coordinator', 'hod', 'quality'));
create policy grades_write on grades for all to authenticated using (app.is_on(project_id, 'chair')) with check (app.is_on(project_id, 'chair'));

create policy notif_own on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_read on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy audit_read on audit_log for select to authenticated using (app.has_role('quality') or app.has_role('admin'));

grant usage on schema app to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on audit_log, gate_decisions, checklist_results from authenticated; -- written only by triggers and record_gate_decision()
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema app to authenticated;
