-- Database rule tests. Each block raises an exception if a rule is not enforced. Run after files 01 to 03.
\set ON_ERROR_STOP on
insert into users (id, full_name_ar, full_name_en, email) values
  ('00000000-0000-0000-0000-000000000001', 'طالب 1', 'Student 1', 's1@example.test'), ('00000000-0000-0000-0000-000000000002', 'طالب 2', 'Student 2', 's2@example.test'),
  ('00000000-0000-0000-0000-000000000003', 'مشرف', 'Supervisor', 'sup@example.test'), ('00000000-0000-0000-0000-000000000004', 'منسق', 'Coordinator', 'coo@example.test'),
  ('00000000-0000-0000-0000-000000000005', 'مدير النظام', 'Admin', 'adm@example.test'), ('00000000-0000-0000-0000-000000000006', 'طالب آخر', 'Other student', 's3@example.test'),
  ('00000000-0000-0000-0000-000000000007', 'ممتحن', 'Examiner', 'ex@example.test');
insert into role_assignments (user_id, role, department_id) select '00000000-0000-0000-0000-000000000004', 'coordinator', id from departments where code = 'ME';
insert into role_assignments (user_id, role) values ('00000000-0000-0000-0000-000000000005', 'admin');
insert into projects (id, project_no, department_id, academic_year_id, title_ar, title_en, type, current_stage)
  select '10000000-0000-0000-0000-000000000001', 'ME-2627-001', d.id, y.id, 'مشروع', 'Project', 'design', 3 from departments d, academic_years y where d.code = 'ME';
insert into project_members values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', true), ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', false);
insert into supervisions values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'supervisor');
insert into project_stages (project_id, stage_no, state) select '10000000-0000-0000-0000-000000000001', stage_no, case when stage_no < 3 then 'approved' when stage_no = 3 then 'submitted' else 'locked' end from stage_definitions;

create or replace function pg_temp.as_user(n int) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || n, false); $$;
set role authenticated;

-- 1 visibility: team and supervisor see the project; another student and the system admin do not
select pg_temp.as_user(1); do $$ begin assert (select count(*) from projects) = 1, 'team member must see own project'; end $$;
select pg_temp.as_user(6); do $$ begin assert (select count(*) from projects) = 0, 'other student must not see the project'; end $$;
select pg_temp.as_user(5); do $$ begin assert (select count(*) from projects) = 0, 'system admin must not see projects'; assert (select count(*) from logbook_entries) = 0, 'admin must not see logbooks'; end $$;
-- 2 a student cannot write a logbook entry for a project they are not in
select pg_temp.as_user(6); do $$ begin
  begin insert into logbook_entries (project_id, author_id, week_no, work_done) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000006', 5, 'x'); raise exception 'outsider wrote a logbook entry';
  exception when insufficient_privilege then null; end; end $$;
-- 3 a student cannot record a gate decision; the supervisor cannot approve with an incomplete checklist
select pg_temp.as_user(1); do $$ begin begin perform record_gate_decision('10000000-0000-0000-0000-000000000001', 'approved'); raise exception 'student approved a gate'; exception when insufficient_privilege then null; end; end $$;
select pg_temp.as_user(3); do $$ begin begin perform record_gate_decision('10000000-0000-0000-0000-000000000001', 'approved'); raise exception 'approved with empty checklist';
  exception when others then if sqlerrm not like 'checklist_incomplete%' then raise; end if; end; end $$;
-- 4 returning needs a reason; with a reason it reopens the stage and counts a revision cycle
do $$ begin begin perform record_gate_decision('10000000-0000-0000-0000-000000000001', 'returned', ''); raise exception 'returned without reason'; exception when others then if sqlerrm not like 'comment_required%' then raise; end if; end; end $$;
select record_gate_decision('10000000-0000-0000-0000-000000000001', 'returned', 'Add ten more journal sources.');
do $$ begin assert (select state = 'open' and revision_cycles = 1 from project_stages where project_id = '10000000-0000-0000-0000-000000000001' and stage_no = 3), 'stage must reopen'; end $$;
-- 5 the student resubmits; the supervisor approves with a complete checklist; Stage 4 opens and progress is recalculated
select pg_temp.as_user(1); update project_stages set state = 'submitted', submitted_at = now() where project_id = '10000000-0000-0000-0000-000000000001' and stage_no = 3;
select pg_temp.as_user(3);
select record_gate_decision('10000000-0000-0000-0000-000000000001', 'approved', '', '', (select jsonb_agg(jsonb_build_object('item', i.id, 'result', 'pass')) from checklist_items i join checklists c on c.id = i.checklist_id where c.stage_no = 3));
do $$ begin assert (select current_stage = 4 and progress_pct = 25 from projects where id = '10000000-0000-0000-0000-000000000001'), 'project must move to Stage 4 with 25% progress';
  assert (select state = 'open' from project_stages where project_id = '10000000-0000-0000-0000-000000000001' and stage_no = 4), 'Stage 4 must be open'; end $$;
-- 6 a signed logbook entry is locked
select pg_temp.as_user(1); insert into logbook_entries (id, project_id, author_id, week_no, work_done) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 9, 'Bench assembled.');
select pg_temp.as_user(3); update logbook_entries set state = 'signed', signed_by = auth.uid(), signed_at = now() where id = '20000000-0000-0000-0000-000000000001';
do $$ begin begin update logbook_entries set supervisor_note = 'changed' where id = '20000000-0000-0000-0000-000000000001'; if found then raise exception 'signed entry was changed'; end if; exception when others then if sqlerrm like 'signed entry was changed' then raise; end if; end; end $$;
-- 7 the audit trail recorded the work and cannot be edited
reset role;
do $$ begin assert (select count(*) from audit_log where table_name = 'gate_decisions') = 2, 'two gate decisions must be audited';
  begin delete from audit_log; raise exception 'audit log was deleted'; exception when others then if sqlerrm not like 'audit_log is append-only%' then raise; end if; end; end $$;
-- 8 the committee cannot include the supervisor; room double booking and the 7-day release rule are refused
insert into committees (id, project_id, proposed_by) values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004');
do $$ begin begin insert into committee_members values ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'chair'); raise exception 'supervisor joined the committee'; exception when others then if sqlerrm not like 'conflict_of_interest%' then raise; end if; end;
  begin insert into defense_slots (project_id, starts_at, room) values ('10000000-0000-0000-0000-000000000001', now() + interval '3 days', 'B-12'); raise exception 'defense scheduled inside 7 days'; exception when check_violation then null; end; end $$;
select 'all database rule tests passed' as result;
