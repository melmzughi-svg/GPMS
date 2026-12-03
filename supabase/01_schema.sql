-- GPMS database schema (PostgreSQL 15+, Supabase). Document UOT-ENG-GP-SRS-02, Section 5: 47 tables.
-- Run order: 01_schema.sql, 02_policies.sql, 03_reference_data.sql.
-- Convention: uuid keys, timestamptz in UTC (shown in Africa/Tripoli by the client), text + CHECK instead of enum types
-- so that a council decision can add a value with one ALTER TABLE.
create extension if not exists pgcrypto;

-- ===== 1. Organization and people =====
create table departments (
  id uuid primary key default gen_random_uuid(), code text not null unique check (code ~ '^[A-Z]{2,4}$'),
  name_ar text not null, name_en text not null, active boolean not null default true);
create table academic_years (
  id uuid primary key default gen_random_uuid(), code text not null unique check (code ~ '^[0-9]{4}$'),
  start_date date not null, end_date date not null check (end_date > start_date), is_current boolean not null default false);
create unique index one_current_year on academic_years (is_current) where is_current;
create table users (
  id uuid primary key, -- equals auth.users.id in Supabase
  full_name_ar text not null, full_name_en text not null, email text not null unique, student_no text unique, staff_no text unique,
  telegram_chat_id text, language text not null default 'ar' check (language in ('ar', 'en')),
  numerals text not null default 'latn' check (numerals in ('latn', 'arab')), active boolean not null default true,
  created_at timestamptz not null default now());
create table role_assignments (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  role text not null check (role in ('student', 'leader', 'supervisor', 'cosupervisor', 'coordinator', 'committee', 'external', 'hod', 'quality', 'admin', 'dean')),
  department_id uuid references departments, academic_year_id uuid references academic_years,
  valid_from date not null default current_date, valid_to date, delegated_by uuid references users,
  check (valid_to is null or valid_to >= valid_from));
create index on role_assignments (user_id, role);
create table settings (
  id uuid primary key default gen_random_uuid(), scope text not null default 'faculty' check (scope in ('faculty', 'department')),
  department_id uuid references departments, key text not null, value jsonb not null, approved_ref text,
  updated_at timestamptz not null default now(), unique (scope, department_id, key),
  check ((scope = 'faculty') = (department_id is null)));

-- ===== 2. Titles and projects =====
create table title_proposals (
  id uuid primary key default gen_random_uuid(), department_id uuid not null references departments, academic_year_id uuid not null references academic_years,
  proposed_by uuid not null references users, title_ar text not null, title_en text not null, summary text not null, objectives text, resources text,
  team_size int not null default 2 check (team_size between 1 and 3), source text not null check (source in ('academic', 'industry', 'student')),
  partner_name text, abet_outcomes int[] not null default '{}', ethics_controlled boolean not null default false,
  state text not null default 'submitted' check (state in ('submitted', 'screened', 'bank', 'assigned', 'rejected')), created_at timestamptz not null default now());
create table projects (
  id uuid primary key default gen_random_uuid(), project_no text not null unique check (project_no ~ '^[A-Z]{2,4}-[0-9]{4}-[0-9]{3}$'),
  title_proposal_id uuid references title_proposals, department_id uuid not null references departments, academic_year_id uuid not null references academic_years,
  title_ar text not null, title_en text not null, type text not null check (type in ('design', 'experimental', 'simulation', 'software', 'field')),
  ethics_controlled boolean not null default false, confidential boolean not null default false, embargo_until date,
  current_stage int not null default 1 check (current_stage between 0 and 12), status text not null default 'green' check (status in ('green', 'amber', 'red')),
  progress_pct int not null default 0 check (progress_pct between 0 and 100), abet_outcomes int[] not null default '{}', created_at timestamptz not null default now());
create index on projects (department_id, academic_year_id, status);
create table project_members (
  project_id uuid not null references projects on delete cascade, user_id uuid not null references users, is_leader boolean not null default false,
  preference_rank int, primary key (project_id, user_id));
create unique index one_leader_per_project on project_members (project_id) where is_leader;
create table supervisions (
  project_id uuid not null references projects on delete cascade, user_id uuid not null references users,
  kind text not null check (kind in ('supervisor', 'cosupervisor')), origin text not null default 'academic' check (origin in ('academic', 'industry')),
  primary key (project_id, user_id));
create unique index one_supervisor_per_project on supervisions (project_id) where kind = 'supervisor';
create table change_requests (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, requested_by uuid not null references users,
  kind text not null check (kind in ('title', 'member', 'supervisor')), reason text not null, old_value text, new_value text,
  decision text check (decision in ('approved', 'rejected')), decided_by uuid references users, decided_at timestamptz, created_at timestamptz not null default now());
create table exceptions (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, requested_by uuid not null references users,
  kind text not null, reason text not null check (length(trim(reason)) > 0), valid_until date,
  decision text check (decision in ('approved', 'rejected')), decided_by uuid references users, decided_at timestamptz, created_at timestamptz not null default now());

-- ===== 3. Stages, gates and checklists =====
create table stage_definitions (
  stage_no int primary key check (stage_no between 0 and 12), name_ar text not null, name_en text not null,
  weight_pct int not null check (weight_pct between 0 and 100), approver_role text not null, endorser_role text, planned_end_week int);
create table stage_deadlines (
  department_id uuid not null references departments, academic_year_id uuid not null references academic_years,
  stage_no int not null references stage_definitions, due_date date not null, primary key (department_id, academic_year_id, stage_no));
create table project_stages (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, stage_no int not null references stage_definitions,
  state text not null default 'locked' check (state in ('locked', 'open', 'submitted', 'endorsed', 'approved', 'rejected', 'not_applicable')),
  opened_at timestamptz, due_date date, original_due_date date, submitted_at timestamptz, closed_at timestamptz, revision_cycles int not null default 0,
  unique (project_id, stage_no));
create table gate_decisions (
  id uuid primary key default gen_random_uuid(), project_stage_id uuid not null references project_stages on delete cascade,
  decision text not null check (decision in ('approved', 'conditions', 'returned', 'rejected', 'endorsed')), comments text,
  council_minute_no text, decided_by uuid not null references users, decided_role text not null, decided_at timestamptz not null default now(),
  file_hashes jsonb not null default '[]',
  check (decision in ('approved', 'endorsed') or length(trim(coalesce(comments, ''))) > 0)); -- FR: a reason is mandatory unless approving
create table checklists (
  id uuid primary key default gen_random_uuid(), code text not null, revision int not null default 0, name text not null,
  stage_no int references stage_definitions, department_id uuid references departments, project_type text,
  state text not null default 'draft' check (state in ('draft', 'approved', 'withdrawn')), unique (code, revision));
create table checklist_items (
  id uuid primary key default gen_random_uuid(), checklist_id uuid not null references checklists on delete cascade, order_no int not null,
  text_ar text not null, text_en text not null, mandatory boolean not null default true, standard_ref text, unique (checklist_id, order_no));
create table checklist_results (
  gate_decision_id uuid not null references gate_decisions on delete cascade, checklist_item_id uuid not null references checklist_items,
  result text not null check (result in ('pass', 'fail', 'na')), note text, primary key (gate_decision_id, checklist_item_id));

-- ===== 4. Documents and working records =====
create table controlled_documents (
  id uuid primary key default gen_random_uuid(), code text not null check (code ~ '^UOT-ENG-([A-Z]{2,4}-)?GP-[A-Z]{1,3}[0-9]{2}$'), revision int not null default 0,
  title_ar text not null, title_en text not null, type text not null check (type in ('POL', 'PRC', 'SRS', 'F', 'T', 'CL', 'R', 'G', 'REG', 'RPT')),
  state text not null default 'draft' check (state in ('draft', 'approved', 'obsolete')), approved_by text, effective_date date, file_path text,
  unique (code, revision));
create unique index one_approved_revision on controlled_documents (code) where state = 'approved';
create table documents (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, stage_no int not null references stage_definitions,
  kind text not null, title text, confidential boolean not null default false, unique (project_id, stage_no, kind));
create table document_versions (
  id uuid primary key default gen_random_uuid(), document_id uuid not null references documents on delete cascade, version_no int not null check (version_no > 0),
  file_path text not null, size bigint not null check (size >= 0), sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid not null references users, uploaded_at timestamptz not null default now(), unique (document_id, version_no));
create table comments (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, document_version_id uuid references document_versions,
  parent_id uuid references comments, author_id uuid not null references users, body text not null check (length(trim(body)) > 0),
  resolved boolean not null default false, created_at timestamptz not null default now());
create table logbook_entries (
  id uuid primary key default gen_random_uuid(), -- generated on the device so an offline entry is never duplicated on retry
  project_id uuid not null references projects on delete cascade, author_id uuid not null references users, week_no int not null check (week_no between 1 and 60),
  work_done text not null, hours numeric(4, 1) not null default 0 check (hours between 0 and 99), problems text, next_plan text,
  state text not null default 'submitted' check (state in ('draft', 'submitted', 'signed', 'returned')), signed_by uuid references users, signed_at timestamptz,
  supervisor_note text, created_at timestamptz not null default now());
create index on logbook_entries (project_id, week_no);
create table meetings (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, held_on date not null,
  attendees text, decisions text not null, recorded_by uuid not null references users, confirmed_by uuid references users, confirmed_at timestamptz);
create table action_items (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings on delete cascade, text text not null,
  owner_id uuid references users, due_date date, done boolean not null default false);
create table tasks (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, name text not null,
  start_date date not null, end_date date not null check (end_date >= start_date), stage_no int references stage_definitions,
  progress int not null default 0 check (progress between 0 and 100), is_milestone boolean not null default false);
create table risks (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, risk text not null, cause text,
  likelihood int not null check (likelihood between 1 and 5), impact int not null check (impact between 1 and 5), mitigation text,
  owner_id uuid references users, status text not null default 'open' check (status in ('open', 'mitigated', 'closed', 'occurred')));
create table references_library (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, citation_key text not null,
  type text not null, year int, title text not null, peer_reviewed boolean not null default false, raw_entry text, unique (project_id, citation_key));
create table test_records (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, performed_on date not null,
  place text, equipment text, software_version text, operator_id uuid references users, file_ids uuid[] not null default '{}', notes text);
create table ethics_approvals (
  id uuid primary key default gen_random_uuid(), project_id uuid not null unique references projects on delete cascade, committee text not null,
  reference_no text not null, approved_on date not null, document_version_id uuid references document_versions, verified_by uuid references users, verified_at timestamptz);
create table similarity_reports (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, tool text not null, checked_on date not null,
  overall_pct numeric(4, 1) not null check (overall_pct between 0 and 100), single_source_pct numeric(4, 1) check (single_source_pct between 0 and 100),
  supervisor_judgment text, document_version_id uuid references document_versions, recorded_by uuid not null references users);
create table declarations (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, user_id uuid not null references users,
  kind text not null check (kind in ('ai_use', 'originality')), tools_used text, purpose text, sections text, signed_at timestamptz not null default now(),
  unique (project_id, user_id, kind));

-- ===== 5. Defense, grades and archive =====
create table committees (
  id uuid primary key default gen_random_uuid(), project_id uuid not null unique references projects on delete cascade, proposed_by uuid not null references users,
  approved_by uuid references users, approved_at timestamptz, moderation_note text);
create table committee_members (
  committee_id uuid not null references committees on delete cascade, user_id uuid not null references users,
  role text not null check (role in ('chair', 'examiner', 'external')), conflict_declared boolean not null default false, primary key (committee_id, user_id));
create unique index one_chair_per_committee on committee_members (committee_id) where role = 'chair';
create table defense_slots (
  project_id uuid primary key references projects on delete cascade, starts_at timestamptz not null, room text not null,
  thesis_released_at timestamptz not null default now(), unique (starts_at, room), -- no room double booking
  check (starts_at >= thesis_released_at + interval '7 days'));
create table rubrics (
  id uuid primary key default gen_random_uuid(), code text not null, revision int not null default 0, name text not null,
  weight_pct int not null check (weight_pct between 0 and 100), assessor text not null check (assessor in ('committee', 'supervisor')), unique (code, revision));
create table rubric_criteria (
  id uuid primary key default gen_random_uuid(), rubric_id uuid not null references rubrics on delete cascade, order_no int not null, text_ar text not null, text_en text not null,
  max_score int not null default 100, weight_pct int not null check (weight_pct between 0 and 100), abet_outcomes int[] not null default '{}');
create table rubric_scores (
  project_id uuid not null references projects on delete cascade, criterion_id uuid not null references rubric_criteria, assessor_id uuid not null references users,
  student_id uuid references users, score numeric(5, 2) not null check (score between 0 and 100), comment text,
  state text not null default 'draft' check (state in ('draft', 'submitted')), submitted_at timestamptz,
  unique nulls not distinct (project_id, criterion_id, assessor_id, student_id));
create table grades (
  project_id uuid not null references projects on delete cascade, student_id uuid not null references users, committee_score numeric(5, 2) not null,
  supervisor_score numeric(5, 2) not null, adjustment numeric(4, 2) not null default 0, final_score numeric(5, 2) not null check (final_score between 0 and 100),
  decision text not null check (decision in ('pass', 'minor', 'major', 'redefense')), released_at timestamptz, primary key (project_id, student_id));
create table corrections (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade, text text not null,
  severity text not null check (severity in ('minor', 'major')), verified_by uuid references users, verified_at timestamptz);
create table archive_records (
  project_id uuid primary key references projects on delete cascade, archive_no text not null unique check (archive_no ~ '^UOT-ENG-[A-Z]{2,4}-GP-TH-[0-9]{4}-[0-9]{3}$'),
  abstract_ar text, abstract_en text, keywords_ar text, keywords_en text, package_path text, complete boolean not null default false,
  check (not complete or (abstract_ar is not null and abstract_en is not null and keywords_ar is not null and keywords_en is not null)));

-- ===== 6. Research papers =====
create table papers (
  id uuid primary key default gen_random_uuid(), project_id uuid not null unique references projects on delete cascade, working_title text not null,
  readiness_score int check (readiness_score between 0 and 100), novelty_rating int check (novelty_rating between 0 and 100), venue_name text,
  venue_type text check (venue_type in ('journal', 'conference')), indexing text, indexing_verified_by uuid references users, indexing_verified_at timestamptz,
  apc text, review_weeks int, state text not null default 'drafting' check (state in ('drafting', 'internal_review', 'submitted', 'under_review', 'revision', 'accepted', 'rejected', 'published')),
  doi text, check (state <> 'published' or doi is not null),
  check (state in ('drafting', 'internal_review') or indexing_verified_by is not null)); -- no submission before the supervisor verifies indexing
create table paper_authors (
  paper_id uuid not null references papers on delete cascade, user_id uuid not null references users, author_order int not null check (author_order > 0),
  corresponding boolean not null default false, credit_roles text[] not null default '{}', agreed_at timestamptz,
  primary key (paper_id, user_id), unique (paper_id, author_order));
create table paper_events (
  id uuid primary key default gen_random_uuid(), paper_id uuid not null references papers on delete cascade, state text not null, occurred_on date not null,
  note text, document_version_id uuid references document_versions);

-- ===== 7. Monitoring =====
create table notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade, project_id uuid references projects on delete cascade,
  channel text not null check (channel in ('in_app', 'email', 'telegram')), template text not null, payload jsonb not null default '{}',
  state text not null default 'queued' check (state in ('queued', 'sent', 'failed', 'read')), sent_at timestamptz, attempts int not null default 0, created_at timestamptz not null default now());
create index on notifications (user_id, state);
create table escalations (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects on delete cascade,
  level text not null check (level in ('amber', 'red', 'council')), reason text not null, notified_user_id uuid not null references users,
  created_at timestamptz not null default now(), acknowledged_at timestamptz);
create table audit_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(), user_id uuid, role text,
  table_name text not null, row_id text, action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')), old_values jsonb, new_values jsonb);
create index on audit_log (table_name, row_id);
create index on audit_log (at);
