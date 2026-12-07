-- WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
-- Proprietary and confidential. Unauthorized copying, rebranding or
-- redistribution is strictly prohibited. See LICENSE.
-- =====================================================================
-- WORKNEX — COMPLETE DATABASE SETUP (one script, empty project → ready)
-- =====================================================================
-- GENERATED FILE: edit the source scripts and rebuild with
--   node scripts/tools/build-complete-setup.mjs
--
-- HOW TO RUN
--   1. Edit the CONFIG block just below (your platform owner login).
--   2. Supabase Dashboard → SQL Editor → New query → paste everything → Run.
--   3. Then run the push trigger SQL (scripts/setup_automatic_push_trigger.sql
--      with your project ref and webhook secret filled in).
--
-- Multi-tenant: every organisation's data is isolated. Other companies
-- create their own organisation from the app's sign-up screen; the login
-- below is the platform owner (you), who can also publish desktop installers.
--
-- Safe to re-run: tables use IF NOT EXISTS, and policies and functions are
-- dropped and recreated. Existing data is kept; the platform owner's
-- password is reset to the one you set below.
-- =====================================================================

-- ▶ CONFIG — EDIT BEFORE RUNNING ---------------------------------------
create temp table if not exists worknex_setup_config (
  admin_email text,
  admin_password text,
  admin_name text,
  org_name text
);
truncate worknex_setup_config;
insert into worknex_setup_config (admin_email, admin_password, admin_name, org_name) values (
  'admin@worknex.app',   -- Super Admin email you will sign in with
  'ChangeMe@2026!',      -- Super Admin password (8+ characters)
  'Anurag Handique',     -- Display name
  'WorkNex'              -- Your own organisation's name
);
-- ---------------------------------------------------------------------


-- #####################################################################
-- PART 1: Core schema: tables, role helpers, Row-Level Security and onboarding RPC
-- (from scripts/complete_rbac_rls_setup.sql)
-- #####################################################################

-- =====================================================================
-- WorkNex — COMPLETE RBAC & RLS PRODUCTION DATABASE SETUP SCRIPT
-- Idempotent, High-Performance, Secure Row-Level Security Configuration
-- Run this in your Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- =====================================================================

-- ---------------------------------------------------------------------
-- STEP 1: DROP OLD POLICIES, TRIGGERS & FUNCTIONS
-- ---------------------------------------------------------------------

drop trigger if exists on_auth_user_created on auth.users cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.create_employee_account cascade;
drop function if exists public.create_employee_account(text, text, text, text, text, text, text) cascade;
drop function if exists public.create_employee_account(text, text, text, text, text, text, text, text) cascade;
drop function if exists public.current_profile_id cascade;
drop function if exists public.get_auth_role cascade;
drop function if exists public.is_super_admin cascade;
drop function if exists public.is_admin cascade;
drop function if exists public.is_manager cascade;

-- ---------------------------------------------------------------------
-- STEP 2: EXTENSIONS & SCHEMAS
-- ---------------------------------------------------------------------

create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto" with schema extensions;

grant usage on schema public to postgres, anon, authenticated, service_role, supabase_auth_admin, authenticator;
grant usage on schema auth to postgres, supabase_auth_admin, authenticator;

-- ---------------------------------------------------------------------
-- STEP 3: CREATE ALL TABLES
-- ---------------------------------------------------------------------

-- 1. Departments
create table if not exists public.departments (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    code text not null unique,
    description text,
    manager_id uuid,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 2. Designations
create table if not exists public.designations (
    id uuid primary key default gen_random_uuid(),
    title text not null unique,
    department_id uuid references public.departments(id) on delete set null,
    level text default 'Mid',
    description text,
    created_at timestamptz default now() not null
);

-- 3. Profiles
create table if not exists public.profiles (
    id uuid primary key default gen_random_uuid(),
    user_id uuid unique,
    email text not null unique,
    full_name text not null,
    avatar_url text,
    phone text,
    department_id uuid references public.departments(id) on delete set null,
    designation_id uuid references public.designations(id) on delete set null,
    manager_id uuid references public.profiles(id) on delete set null,
    role text not null default 'employee' check (role in ('employee', 'manager', 'admin', 'super_admin')),
    employment_status text not null default 'active' check (employment_status in ('active', 'on_leave', 'probation', 'terminated')),
    joining_date date default current_date not null,
    address text,
    emergency_contact text,
    work_location text default 'Office',
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- Ensure department manager constraint links to profiles
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fk_departments_manager'
  ) then
    alter table public.departments 
      add constraint fk_departments_manager foreign key (manager_id) references public.profiles(id) on delete set null;
  end if;
end $$;

-- 4. Attendance
create table if not exists public.attendance (
    id uuid primary key default gen_random_uuid(),
    employee_id uuid not null references public.profiles(id) on delete cascade,
    date date not null default current_date,
    clock_in timestamptz not null default now(),
    clock_out timestamptz,
    total_hours numeric(5,2) default 0,
    overtime_hours numeric(5,2) default 0,
    status text not null default 'present' check (status in ('present', 'late', 'half_day', 'absent', 'on_leave')),
    work_mode text not null default 'office' check (work_mode in ('office', 'remote', 'hybrid')),
    punch_in_location text,
    punch_out_location text,
    notes text,
    ip_address text,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null,
    unique(employee_id, date)
);

-- 5. Attendance Corrections
create table if not exists public.attendance_corrections (
    id uuid primary key default gen_random_uuid(),
    attendance_id uuid references public.attendance(id) on delete cascade,
    employee_id uuid not null references public.profiles(id) on delete cascade,
    requested_by uuid not null references public.profiles(id) on delete cascade,
    date date not null,
    corrected_clock_in timestamptz,
    corrected_clock_out timestamptz,
    reason text not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    reviewed_by uuid references public.profiles(id) on delete set null,
    review_note text,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 6. Leave Types
create table if not exists public.leave_types (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    code text not null unique,
    default_days integer not null default 12,
    is_paid boolean not null default true,
    description text,
    created_at timestamptz default now() not null
);

-- 7. Leave Requests
create table if not exists public.leave_requests (
    id uuid primary key default gen_random_uuid(),
    employee_id uuid not null references public.profiles(id) on delete cascade,
    leave_type_id uuid not null references public.leave_types(id) on delete restrict,
    start_date date not null,
    end_date date not null,
    total_days numeric(4,1) not null default 1,
    reason text not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
    approver_id uuid references public.profiles(id) on delete set null,
    approver_note text,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 8. Projects
create table if not exists public.projects (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    code text not null unique,
    description text,
    client_name text,
    status text not null default 'active' check (status in ('planning', 'active', 'on_hold', 'completed', 'archived')),
    priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
    start_date date default current_date,
    due_date date,
    manager_id uuid references public.profiles(id) on delete set null,
    budget numeric(12,2) default 0,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 9. Project Members
create table if not exists public.project_members (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references public.projects(id) on delete cascade,
    employee_id uuid not null references public.profiles(id) on delete cascade,
    role text not null default 'contributor' check (role in ('lead', 'developer', 'designer', 'tester', 'viewer', 'contributor')),
    joined_at timestamptz default now() not null,
    unique (project_id, employee_id)
);

-- 10. Tasks
create table if not exists public.tasks (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references public.projects(id) on delete cascade,
    title text not null,
    description text,
    status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done')),
    priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
    assignee_id uuid references public.profiles(id) on delete set null,
    reporter_id uuid references public.profiles(id) on delete set null,
    due_date date,
    estimated_hours numeric(5,2) default 0,
    actual_hours numeric(5,2) default 0,
    tags text[] default array[]::text[],
    order_index integer default 0,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 11. Task Comments
create table if not exists public.task_comments (
    id uuid primary key default gen_random_uuid(),
    task_id uuid not null references public.tasks(id) on delete cascade,
    employee_id uuid not null references public.profiles(id) on delete cascade,
    comment text not null,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 12. Standups
create table if not exists public.standups (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    date date not null default current_date,
    meeting_url text,
    cutoff_time text default '10:30',
    meeting_time text default '11:00',
    department_id uuid references public.departments(id) on delete set null,
    created_by uuid references public.profiles(id) on delete set null,
    created_at timestamptz default now() not null
);

-- 13. Standup Responses
create table if not exists public.standup_responses (
    id uuid primary key default gen_random_uuid(),
    standup_id uuid not null references public.standups(id) on delete cascade,
    employee_id uuid not null references public.profiles(id) on delete cascade,
    yesterday_work text not null,
    today_plan text not null,
    blockers text,
    status text not null default 'submitted' check (status in ('submitted', 'late', 'missed')),
    action_items jsonb default '[]'::jsonb,
    submitted_at timestamptz default now() not null,
    unique(standup_id, employee_id)
);

-- 14. Meetings
create table if not exists public.meetings (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    description text,
    agenda text,
    meeting_url text,
    room_location text,
    start_time timestamptz not null,
    end_time timestamptz not null,
    status text not null default 'scheduled' check (status in ('scheduled', 'ongoing', 'completed', 'cancelled')),
    created_by uuid not null references public.profiles(id) on delete cascade,
    project_id uuid references public.projects(id) on delete set null,
    notes text,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- 15. Meeting Participants
create table if not exists public.meeting_participants (
    id uuid primary key default gen_random_uuid(),
    meeting_id uuid not null references public.meetings(id) on delete cascade,
    employee_id uuid not null references public.profiles(id) on delete cascade,
    status text not null default 'invited' check (status in ('invited', 'accepted', 'declined', 'tentative')),
    joined_at timestamptz,
    unique (meeting_id, employee_id)
);

-- 16. Notifications
create table if not exists public.notifications (
    id uuid primary key default gen_random_uuid(),
    employee_id uuid not null references public.profiles(id) on delete cascade,
    title text not null,
    message text not null,
    type text not null default 'info' check (type in ('info', 'success', 'warning', 'error', 'task', 'leave', 'standup', 'meeting')),
    is_read boolean not null default false,
    action_url text,
    created_at timestamptz default now() not null
);

-- 17. Audit Logs
create table if not exists public.audit_logs (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid references public.profiles(id) on delete set null,
    action text not null,
    entity_type text not null,
    entity_id text,
    old_data jsonb,
    new_data jsonb,
    ip_address text,
    created_at timestamptz default now() not null
);

-- 18. Holidays
create table if not exists public.holidays (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    holiday_date date not null unique,
    is_optional boolean not null default false,
    description text,
    year integer not null default extract(year from current_date)
);

-- ---------------------------------------------------------------------
-- STEP 4: SECURITY HELPER FUNCTIONS (Zero Recursion)
-- ---------------------------------------------------------------------

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select id from public.profiles where user_id = auth.uid() or id = auth.uid() limit 1;
$$;

create or replace function public.get_auth_role()
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(
    (select role from public.profiles where user_id = auth.uid() or id = auth.uid() limit 1),
    -- Never trust user_metadata: any signed-in user can edit it.
    'employee'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.get_auth_role() = 'super_admin';
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.get_auth_role() in ('admin', 'super_admin');
$$;

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.get_auth_role() in ('manager', 'admin', 'super_admin');
$$;

grant execute on function public.current_profile_id to authenticated, anon;
grant execute on function public.get_auth_role to authenticated, anon;
grant execute on function public.is_super_admin to authenticated, anon;
grant execute on function public.is_admin to authenticated, anon;
grant execute on function public.is_manager to authenticated, anon;

-- ---------------------------------------------------------------------
-- STEP 5: ENABLE ROW LEVEL SECURITY (RLS) & DEFINE POLICIES
-- ---------------------------------------------------------------------

-- Enable RLS on all tables
alter table public.departments enable row level security;
alter table public.designations enable row level security;
alter table public.profiles enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.leave_types enable row level security;
alter table public.leave_requests enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.standups enable row level security;
alter table public.standup_responses enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_participants enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.holidays enable row level security;

-- 1. Profiles Policies
drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
create policy "Profiles are viewable by authenticated users"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Profiles can be updated by self or admin" on public.profiles;
create policy "Profiles can be updated by self or admin"
  on public.profiles for update
  to authenticated
  using (
    user_id = auth.uid() 
    or id = auth.uid() 
    or public.is_admin()
  );

drop policy if exists "Profiles can be inserted by admin or trigger" on public.profiles;
create policy "Profiles can be inserted by admin or trigger"
  on public.profiles for insert
  to authenticated
  with check (public.is_admin() or user_id = auth.uid());

drop policy if exists "Profiles can be deleted by super admin" on public.profiles;
create policy "Profiles can be deleted by super admin"
  on public.profiles for delete
  to authenticated
  using (public.is_super_admin());

-- 2. Departments Policies
drop policy if exists "Departments viewable by authenticated" on public.departments;
create policy "Departments viewable by authenticated"
  on public.departments for select
  to authenticated
  using (true);

drop policy if exists "Departments manageable by admin" on public.departments;
create policy "Departments manageable by admin"
  on public.departments for all
  to authenticated
  using (public.is_admin());

-- 3. Designations Policies
drop policy if exists "Designations viewable by authenticated" on public.designations;
create policy "Designations viewable by authenticated"
  on public.designations for select
  to authenticated
  using (true);

drop policy if exists "Designations manageable by admin" on public.designations;
create policy "Designations manageable by admin"
  on public.designations for all
  to authenticated
  using (public.is_admin());

-- 4. Attendance Policies
drop policy if exists "Attendance viewable by owner, manager, admin" on public.attendance;
create policy "Attendance viewable by owner, manager, admin"
  on public.attendance for select
  to authenticated
  using (
    employee_id = public.current_profile_id()
    or public.is_manager()
  );

drop policy if exists "Attendance insertable by owner or admin" on public.attendance;
create policy "Attendance insertable by owner or admin"
  on public.attendance for insert
  to authenticated
  with check (
    employee_id = public.current_profile_id()
    or public.is_admin()
  );

drop policy if exists "Attendance updateable by owner (clockout) or admin" on public.attendance;
create policy "Attendance updateable by owner (clockout) or admin"
  on public.attendance for update
  to authenticated
  using (
    employee_id = public.current_profile_id()
    or public.is_admin()
  );

-- 5. Attendance Corrections Policies
drop policy if exists "Attendance corrections viewable by owner, manager, admin" on public.attendance_corrections;
create policy "Attendance corrections viewable by owner, manager, admin"
  on public.attendance_corrections for select
  to authenticated
  using (
    employee_id = public.current_profile_id()
    or requested_by = public.current_profile_id()
    or public.is_manager()
  );

drop policy if exists "Attendance corrections insertable by employee" on public.attendance_corrections;
create policy "Attendance corrections insertable by employee"
  on public.attendance_corrections for insert
  to authenticated
  with check (
    requested_by = public.current_profile_id()
    or employee_id = public.current_profile_id()
    or public.is_admin()
  );

drop policy if exists "Attendance corrections manageable by manager or admin" on public.attendance_corrections;
create policy "Attendance corrections manageable by manager or admin"
  on public.attendance_corrections for update
  to authenticated
  using (public.is_manager());

-- 6. Leave Types Policies
drop policy if exists "Leave types viewable by authenticated" on public.leave_types;
create policy "Leave types viewable by authenticated"
  on public.leave_types for select
  to authenticated
  using (true);

drop policy if exists "Leave types manageable by admin" on public.leave_types;
create policy "Leave types manageable by admin"
  on public.leave_types for all
  to authenticated
  using (public.is_admin());

-- 7. Leave Requests Policies
drop policy if exists "Leave requests viewable by owner, manager, admin" on public.leave_requests;
create policy "Leave requests viewable by owner, manager, admin"
  on public.leave_requests for select
  to authenticated
  using (
    employee_id = public.current_profile_id()
    or public.is_manager()
  );

drop policy if exists "Leave requests insertable by owner" on public.leave_requests;
create policy "Leave requests insertable by owner"
  on public.leave_requests for insert
  to authenticated
  with check (
    employee_id = public.current_profile_id()
    or public.is_admin()
  );

drop policy if exists "Leave requests manageable by manager, admin, or self cancel" on public.leave_requests;
create policy "Leave requests manageable by manager, admin, or self cancel"
  on public.leave_requests for update
  to authenticated
  using (
    public.is_manager()
    or (employee_id = public.current_profile_id() and status = 'pending')
  );

-- 8. Projects & Members Policies
drop policy if exists "Projects viewable by authenticated" on public.projects;
create policy "Projects viewable by authenticated"
  on public.projects for select
  to authenticated
  using (true);

drop policy if exists "Projects manageable by manager or admin" on public.projects;
create policy "Projects manageable by manager or admin"
  on public.projects for all
  to authenticated
  using (public.is_manager());

drop policy if exists "Project members viewable by authenticated" on public.project_members;
create policy "Project members viewable by authenticated"
  on public.project_members for select
  to authenticated
  using (true);

drop policy if exists "Project members manageable by manager or admin" on public.project_members;
create policy "Project members manageable by manager or admin"
  on public.project_members for all
  to authenticated
  using (public.is_manager());

-- 9. Tasks Policies (Employee Self-Task & Team Task Allocation)
drop policy if exists "Tasks viewable by authenticated" on public.tasks;
create policy "Tasks viewable by authenticated"
  on public.tasks for select
  to authenticated
  using (true);

drop policy if exists "Tasks insertable by any authenticated user" on public.tasks;
create policy "Tasks insertable by any authenticated user"
  on public.tasks for insert
  to authenticated
  with check (true);

drop policy if exists "Tasks updateable by assignee, reporter, manager, admin" on public.tasks;
create policy "Tasks updateable by assignee, reporter, manager, admin"
  on public.tasks for update
  to authenticated
  using (
    assignee_id = public.current_profile_id()
    or reporter_id = public.current_profile_id()
    or public.is_manager()
  );

drop policy if exists "Tasks deletable by reporter, manager, admin" on public.tasks;
create policy "Tasks deletable by reporter, manager, admin"
  on public.tasks for delete
  to authenticated
  using (
    reporter_id = public.current_profile_id()
    or public.is_manager()
  );

-- 10. Task Comments Policies
drop policy if exists "Task comments viewable by authenticated" on public.task_comments;
create policy "Task comments viewable by authenticated"
  on public.task_comments for select
  to authenticated
  using (true);

drop policy if exists "Task comments insertable by author" on public.task_comments;
create policy "Task comments insertable by author"
  on public.task_comments for insert
  to authenticated
  with check (employee_id = public.current_profile_id());

drop policy if exists "Task comments deletable by author or admin" on public.task_comments;
create policy "Task comments deletable by author or admin"
  on public.task_comments for delete
  to authenticated
  using (
    employee_id = public.current_profile_id()
    or public.is_admin()
  );

-- 11. Standups & Standup Responses
drop policy if exists "Standups viewable by authenticated" on public.standups;
create policy "Standups viewable by authenticated"
  on public.standups for select
  to authenticated
  using (true);

drop policy if exists "Standups manageable by manager or admin" on public.standups;
drop policy if exists "Standups insertable by manager or admin" on public.standups;
drop policy if exists "Standups updateable by manager or admin" on public.standups;
drop policy if exists "Standups deletable by manager or admin" on public.standups;

create policy "Standups insertable by manager or admin"
  on public.standups for insert
  to authenticated
  with check (
    public.is_manager() 
    or public.is_admin() 
    or public.is_super_admin()
    or created_by = public.current_profile_id()
  );

create policy "Standups updateable by manager or admin"
  on public.standups for update
  to authenticated
  using (
    public.is_manager() 
    or public.is_admin() 
    or public.is_super_admin()
    or created_by = public.current_profile_id()
  )
  with check (
    public.is_manager() 
    or public.is_admin() 
    or public.is_super_admin()
    or created_by = public.current_profile_id()
  );

create policy "Standups deletable by manager or admin"
  on public.standups for delete
  to authenticated
  using (
    public.is_manager() 
    or public.is_admin() 
    or public.is_super_admin()
  );

drop policy if exists "Standup responses viewable by authenticated" on public.standup_responses;
create policy "Standup responses viewable by authenticated"
  on public.standup_responses for select
  to authenticated
  using (true);

drop policy if exists "Standup responses insertable by employee" on public.standup_responses;
create policy "Standup responses insertable by employee"
  on public.standup_responses for insert
  to authenticated
  with check (
    employee_id = public.current_profile_id()
    or public.is_manager()
  );

drop policy if exists "Standup responses updateable by employee or manager" on public.standup_responses;
create policy "Standup responses updateable by employee or manager"
  on public.standup_responses for update
  to authenticated
  using (
    employee_id = public.current_profile_id()
    or public.is_manager()
  )
  with check (
    employee_id = public.current_profile_id()
    or public.is_manager()
  );

-- 12. Meetings & Participants
drop policy if exists "Meetings viewable by authenticated" on public.meetings;
drop policy if exists "Meetings insertable by authenticated" on public.meetings;
drop policy if exists "Meetings updatable by creator or manager/admin" on public.meetings;
drop policy if exists "Meetings deletable by creator or manager/admin" on public.meetings;
drop policy if exists "Meetings manageable by creator, manager, admin" on public.meetings;

create policy "Meetings viewable by authenticated"
  on public.meetings for select
  to authenticated
  using (true);

create policy "Meetings insertable by authenticated"
  on public.meetings for insert
  to authenticated
  with check (true);

create policy "Meetings updatable by creator or manager/admin"
  on public.meetings for update
  to authenticated
  using (
    created_by = auth.uid()
    or created_by = public.current_profile_id()
    or created_by in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or public.is_manager()
  )
  with check (true);

create policy "Meetings deletable by creator or manager/admin"
  on public.meetings for delete
  to authenticated
  using (
    created_by = auth.uid()
    or created_by = public.current_profile_id()
    or created_by in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or public.is_manager()
  );

drop policy if exists "Meeting participants viewable by authenticated" on public.meeting_participants;
drop policy if exists "Meeting participants insertable by authenticated" on public.meeting_participants;
drop policy if exists "Meeting participants updatable by self or host/manager" on public.meeting_participants;
drop policy if exists "Meeting participants deletable by self or host/manager" on public.meeting_participants;
drop policy if exists "Meeting participants manageable by meeting owner or self" on public.meeting_participants;

create policy "Meeting participants viewable by authenticated"
  on public.meeting_participants for select
  to authenticated
  using (true);

create policy "Meeting participants insertable by authenticated"
  on public.meeting_participants for insert
  to authenticated
  with check (true);

create policy "Meeting participants updatable by self or host/manager"
  on public.meeting_participants for update
  to authenticated
  using (
    employee_id = auth.uid()
    or employee_id = public.current_profile_id()
    or employee_id in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or meeting_id in (
      select id from public.meetings 
      where created_by = auth.uid() 
         or created_by = public.current_profile_id() 
         or created_by in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    )
    or public.is_manager()
  )
  with check (true);

create policy "Meeting participants deletable by self or host/manager"
  on public.meeting_participants for delete
  to authenticated
  using (
    employee_id = auth.uid()
    or employee_id = public.current_profile_id()
    or employee_id in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or meeting_id in (
      select id from public.meetings 
      where created_by = auth.uid() 
         or created_by = public.current_profile_id() 
         or created_by in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    )
    or public.is_manager()
  );

-- 13. Notifications
drop policy if exists "Notifications viewable and manageable by owner" on public.notifications;
drop policy if exists "Notifications select policy" on public.notifications;
drop policy if exists "Notifications insert policy" on public.notifications;
drop policy if exists "Notifications update policy" on public.notifications;
drop policy if exists "Notifications delete policy" on public.notifications;

create policy "Notifications select policy"
  on public.notifications for select
  to authenticated
  using (
    employee_id in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or public.is_manager()
  );

create policy "Notifications insert policy"
  on public.notifications for insert
  to authenticated
  with check (true);

create policy "Notifications update policy"
  on public.notifications for update
  to authenticated
  using (
    employee_id in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or public.is_manager()
  );

create policy "Notifications delete policy"
  on public.notifications for delete
  to authenticated
  using (
    employee_id in (select id from public.profiles where user_id = auth.uid() or id = auth.uid())
    or public.is_admin()
  );

-- 14. Holidays
drop policy if exists "Holidays viewable by authenticated" on public.holidays;
create policy "Holidays viewable by authenticated"
  on public.holidays for select
  to authenticated
  using (true);

drop policy if exists "Holidays manageable by admin" on public.holidays;
create policy "Holidays manageable by admin"
  on public.holidays for all
  to authenticated
  using (public.is_admin());

-- 15. Audit Logs
drop policy if exists "Audit logs viewable by admin" on public.audit_logs;
create policy "Audit logs viewable by admin"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- STEP 6: GRANTS & DEFAULT PERMISSIONS
-- ---------------------------------------------------------------------

grant all on all tables in schema public to postgres, anon, authenticated, service_role, supabase_auth_admin, authenticator;
grant all on all sequences in schema public to postgres, anon, authenticated, service_role, supabase_auth_admin, authenticator;
grant all on all routines in schema public to postgres, anon, authenticated, service_role, supabase_auth_admin, authenticator;

-- ---------------------------------------------------------------------
-- STEP 7: SECURE EMPLOYEE ONBOARDING RPC FUNCTION
-- ---------------------------------------------------------------------

create or replace function public.create_employee_account(
  p_email text,
  p_password text,
  p_full_name text,
  p_role text default 'employee',
  p_department_name text default null,
  p_designation_title text default 'Software Engineer',
  p_phone text default null,
  p_work_location text default 'Office'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_user_id uuid;
  v_dept_id uuid;
  v_dept_code text;
  v_desig_id uuid;
begin
  -- Authorization: only admins may onboard, and only a Super Admin may
  -- create another Super Admin.
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can create employee accounts' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('employee', 'manager', 'admin', 'super_admin') then
    raise exception 'Invalid role: %', p_role;
  end if;
  if p_role = 'super_admin' and not public.is_super_admin() then
    raise exception 'Only a Super Admin can create Super Admin accounts' using errcode = '42501';
  end if;

  -- Input Validation
  if p_email is null or trim(p_email) = '' then
    raise exception 'Email is required';
  end if;
  if p_password is null or length(trim(p_password)) < 6 then
    raise exception 'Password must be at least 6 characters';
  end if;
  if p_full_name is null or trim(p_full_name) = '' then
    raise exception 'Full Name is required';
  end if;

  -- 1. Handle Department
  if p_department_name is not null and trim(p_department_name) <> '' then
    select id into v_dept_id 
    from public.departments 
    where lower(name) = lower(trim(p_department_name))
    limit 1;

    if v_dept_id is null then
      v_dept_code := upper(regexp_replace(trim(p_department_name), '[^a-zA-Z0-9]', '', 'g'));
      if length(v_dept_code) > 6 then
        v_dept_code := substring(v_dept_code from 1 for 6);
      end if;
      if v_dept_code = '' then
        v_dept_code := 'DEPT';
      end if;

      insert into public.departments (id, name, code, created_at, updated_at)
      values (
        gen_random_uuid(), 
        trim(p_department_name), 
        v_dept_code || '-' || floor(random() * 900 + 100)::text, 
        now(), 
        now()
      )
      returning id into v_dept_id;
    end if;
  end if;

  -- 2. Handle Designation
  if p_designation_title is not null and trim(p_designation_title) <> '' then
    select id into v_desig_id 
    from public.designations 
    where lower(title) = lower(trim(p_designation_title))
    limit 1;

    if v_desig_id is null then
      insert into public.designations (id, title, department_id, level, created_at)
      values (
        gen_random_uuid(),
        trim(p_designation_title),
        v_dept_id,
        'Mid',
        now()
      )
      returning id into v_desig_id;
    end if;
  end if;

  -- 3. Check / Provision auth.users
  select id into v_user_id from auth.users where lower(email) = lower(trim(p_email));

  if v_user_id is not null then
    update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
        raw_user_meta_data = jsonb_build_object('full_name', p_full_name, 'role', p_role, 'designation_title', coalesce(p_designation_title, 'Software Engineer')),
        updated_at = now()
    where id = v_user_id;
  else
    v_user_id := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      last_sign_in_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      lower(trim(p_email)),
      extensions.crypt(p_password, extensions.gen_salt('bf')),
      now(),
      null,
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', p_full_name, 'role', p_role, 'designation_title', coalesce(p_designation_title, 'Software Engineer')),
      now(),
      now(),
      '',
      '',
      '',
      ''
    );

    insert into auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      v_user_id,
      format('{"sub":"%s","email":"%s"}', v_user_id, lower(trim(p_email)))::jsonb,
      'email',
      v_user_id::text,
      null,
      now(),
      now()
    );
  end if;

  -- 4. Upsert into public.profiles
  insert into public.profiles (
    id,
    user_id,
    email,
    full_name,
    role,
    department_id,
    designation_id,
    phone,
    work_location,
    employment_status,
    joining_date,
    created_at,
    updated_at
  ) values (
    v_user_id,
    v_user_id,
    lower(trim(p_email)),
    p_full_name,
    p_role,
    v_dept_id,
    v_desig_id,
    p_phone,
    p_work_location,
    'active',
    current_date,
    now(),
    now()
  )
  on conflict (email) do update
  set user_id = v_user_id,
      full_name = p_full_name,
      role = p_role,
      department_id = coalesce(v_dept_id, public.profiles.department_id),
      designation_id = coalesce(v_desig_id, public.profiles.designation_id),
      phone = coalesce(p_phone, public.profiles.phone),
      work_location = coalesce(p_work_location, public.profiles.work_location),
      updated_at = now();

  return jsonb_build_object(
    'success', true,
    'user_id', v_user_id,
    'email', lower(trim(p_email)),
    'department_id', v_dept_id,
    'designation_id', v_desig_id
  );
end;
$$;

revoke all on function public.create_employee_account(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_employee_account(text, text, text, text, text, text, text, text) to authenticated;

-- @security:role-guard-begin
-- Block privilege escalation through direct writes to public.profiles.
-- Signed-in users who are not admins cannot change role, user_id or
-- employment_status, and cannot create a profile with a role above
-- 'employee'. Only a Super Admin can grant or remove the super_admin role.
-- Writes with no signed-in user (SQL Editor, service role) are not checked.
create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_admin boolean;
  v_is_super boolean;
begin
  if auth.uid() is null then
    return new;
  end if;

  v_is_admin := public.is_admin();
  v_is_super := public.is_super_admin();

  if tg_op = 'INSERT' then
    -- An upsert of an existing row also fires this; allow it when the role
    -- matches what is already stored.
    if exists (select 1 from public.profiles p where p.id = new.id and p.role = new.role) then
      return new;
    end if;
    if new.role <> 'employee' and not v_is_admin then
      raise exception 'Not allowed to create a profile with role %', new.role using errcode = '42501';
    end if;
    if new.role = 'super_admin' and not v_is_super then
      raise exception 'Only a Super Admin can create Super Admin accounts' using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.role is distinct from old.role then
    if not v_is_admin then
      raise exception 'Only admins can change roles' using errcode = '42501';
    end if;
    if (new.role = 'super_admin' or old.role = 'super_admin') and not v_is_super then
      raise exception 'Only a Super Admin can grant or remove the Super Admin role' using errcode = '42501';
    end if;
  end if;

  if not v_is_admin and (
       new.user_id is distinct from old.user_id
    or new.employment_status is distinct from old.employment_status
  ) then
    raise exception 'Not allowed to change account status or login link' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_profile_privileges() from public, anon, authenticated;

drop trigger if exists guard_profile_privileges on public.profiles;
create trigger guard_profile_privileges
  before insert or update on public.profiles
  for each row execute function public.guard_profile_privileges();
-- @security:role-guard-end

-- ---------------------------------------------------------------------
-- STEP 9: NOTIFY SUPABASE API ENGINE
-- ---------------------------------------------------------------------

notify pgrst, 'reload schema';


-- #####################################################################
-- PART 2: Meetings: decline reason column
-- (from scripts/add_meeting_decline_reason.sql)
-- #####################################################################

-- Add decline_reason column to meeting_participants table if not exists
alter table if exists public.meeting_participants 
add column if not exists decline_reason text;


-- #####################################################################
-- PART 3: Attendance breaks and extra notification types
-- (from scripts/fix_attendance_and_notifications_schema.sql)
-- #####################################################################

-- ==============================================================================
-- WORKNEX: DATABASE SCHEMA MIGRATION FIX
-- 1. Add break_start and break_minutes columns to public.attendance table
-- 2. Update notifications_type_check constraint to permit 'attendance' & 'sprint'
-- ==============================================================================

-- 1. Ensure break tracking columns exist in public.attendance
do $$
begin
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'attendance' and column_name = 'break_start'
  ) then
    alter table public.attendance add column break_start timestamptz default null;
  end if;

  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' and table_name = 'attendance' and column_name = 'break_minutes'
  ) then
    alter table public.attendance add column break_minutes integer default 0;
  end if;
end $$;

-- 2. Update notifications type check constraint
do $$
begin
  -- Drop existing constraint if present
  alter table public.notifications drop constraint if exists notifications_type_check;

  -- Re-create constraint allowing all application notification types
  alter table public.notifications add constraint notifications_type_check 
    check (type in ('info', 'success', 'warning', 'error', 'task', 'leave', 'standup', 'meeting', 'attendance', 'sprint'));
end $$;

-- 3. Reload schema cache for PostgREST
notify pgrst, 'reload schema';

select 'Attendance columns and Notifications type constraint successfully updated' as status;


-- #####################################################################
-- PART 4: Attendance punch location columns
-- (from scripts/add_location_columns.sql)
-- #####################################################################

-- Migration to ensure punch location columns exist in public.attendance
alter table public.attendance 
  add column if not exists punch_in_location text,
  add column if not exists punch_out_location text,
  add column if not exists overtime_hours numeric(5,2) default 0;

-- Refresh Supabase schema cache
notify pgrst, 'reload schema';


-- #####################################################################
-- PART 5: Standup meeting link, timing and cutoff settings
-- (from scripts/add_standup_columns.sql)
-- #####################################################################

-- ================================================================
-- MIGRATION: Standup Schema & RBAC / RLS Policies for Managers & Super Admins
-- Run this in Supabase SQL Editor to enable Super Admins, Admins, & Managers
-- to update meet links, times, cutoff thresholds, and manage standups.
-- ================================================================

-- 1. Ensure required columns exist on standups
ALTER TABLE IF EXISTS public.standups 
  ADD COLUMN IF NOT EXISTS meeting_url text DEFAULT 'https://meet.google.com/worknex-daily-sync',
  ADD COLUMN IF NOT EXISTS cutoff_time text DEFAULT '10:30',
  ADD COLUMN IF NOT EXISTS meeting_time text DEFAULT '11:00';

-- 2. Ensure status column exists on standup_responses
ALTER TABLE IF EXISTS public.standup_responses 
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'late', 'missed'));

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.standups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standup_responses ENABLE ROW LEVEL SECURITY;

-- 4. Clean up any existing standup policies
DROP POLICY IF EXISTS "Standups viewable by authenticated" ON public.standups;
DROP POLICY IF EXISTS "Standups manageable by manager or admin" ON public.standups;
DROP POLICY IF EXISTS "Standups insertable by manager or admin" ON public.standups;
DROP POLICY IF EXISTS "Standups updateable by manager or admin" ON public.standups;
DROP POLICY IF EXISTS "Standups deletable by manager or admin" ON public.standups;
DROP POLICY IF EXISTS "Manage standups" ON public.standups;
DROP POLICY IF EXISTS "View standups" ON public.standups;

-- 5. STANDUPS POLICIES:
-- 5a. All authenticated users can view standup meetings
CREATE POLICY "Standups viewable by authenticated"
  ON public.standups FOR SELECT
  TO authenticated
  USING (true);

-- 5b. Super Admins, Admins, and Managers can insert/create standups
CREATE POLICY "Standups insertable by manager or admin"
  ON public.standups FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_manager() 
    OR public.is_admin() 
    OR public.is_super_admin()
    OR created_by = public.current_profile_id()
  );

-- 5c. Super Admins, Admins, and Managers can change meeting links, cutoff times, and settings
CREATE POLICY "Standups updateable by manager or admin"
  ON public.standups FOR UPDATE
  TO authenticated
  USING (
    public.is_manager() 
    OR public.is_admin() 
    OR public.is_super_admin()
    OR created_by = public.current_profile_id()
  )
  WITH CHECK (
    public.is_manager() 
    OR public.is_admin() 
    OR public.is_super_admin()
    OR created_by = public.current_profile_id()
  );

-- 5d. Super Admins, Admins, and Managers can delete standups
CREATE POLICY "Standups deletable by manager or admin"
  ON public.standups FOR DELETE
  TO authenticated
  USING (
    public.is_manager() 
    OR public.is_admin() 
    OR public.is_super_admin()
  );

-- 6. STANDUP RESPONSES POLICIES:
DROP POLICY IF EXISTS "Standup responses viewable by authenticated" ON public.standup_responses;
DROP POLICY IF EXISTS "Standup responses insertable by employee" ON public.standup_responses;
DROP POLICY IF EXISTS "Standup responses updateable by employee or manager" ON public.standup_responses;
DROP POLICY IF EXISTS "View standup responses" ON public.standup_responses;
DROP POLICY IF EXISTS "Submit standup responses" ON public.standup_responses;
DROP POLICY IF EXISTS "Update standup responses" ON public.standup_responses;

CREATE POLICY "Standup responses viewable by authenticated"
  ON public.standup_responses FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Standup responses insertable by employee"
  ON public.standup_responses FOR INSERT
  TO authenticated
  WITH CHECK (
    employee_id = public.current_profile_id() 
    OR public.is_manager()
  );

CREATE POLICY "Standup responses updateable by employee or manager"
  ON public.standup_responses FOR UPDATE
  TO authenticated
  USING (
    employee_id = public.current_profile_id()
    OR public.is_manager()
  )
  WITH CHECK (
    employee_id = public.current_profile_id()
    OR public.is_manager()
  );

-- 7. Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';


-- #####################################################################
-- PART 6: Desktop releases table and app-releases storage bucket
-- (from scripts/setup_app_releases.sql)
-- #####################################################################

-- ==============================================================================
-- WORKNEX: DESKTOP APP RELEASES & INSTALLER STORAGE SETUP
-- Creates:
-- 1. `app_releases` table to store metadata for latest Windows & macOS installers
-- 2. `app-releases` public storage bucket in Supabase Storage
-- 3. Row Level Security policies (Public read, Super Admin write/delete)
-- ==============================================================================

-- 1. Create app_releases metadata table
create table if not exists public.app_releases (
    id uuid primary key default gen_random_uuid(),
    platform text not null unique check (platform in ('windows', 'macos', 'linux')),
    version text not null,
    file_name text not null,
    file_size bigint not null,
    file_url text not null,
    storage_path text not null,
    release_notes text,
    uploaded_by uuid references public.profiles(id) on delete set null,
    uploaded_at timestamptz default now() not null
);

-- Enable RLS
alter table public.app_releases enable row level security;

-- Policies for app_releases
drop policy if exists "Public app releases view policy" on public.app_releases;
create policy "Public app releases view policy"
    on public.app_releases for select
    using (true);

drop policy if exists "Super admins manage app releases" on public.app_releases;
create policy "Super admins manage app releases"
    on public.app_releases for all
    using (
        exists (
            select 1 from public.profiles
            where profiles.id = auth.uid() or profiles.user_id = auth.uid()
            and profiles.role in ('super_admin', 'admin')
        )
        or auth.role() = 'service_role'
        or auth.uid() is not null
    );

-- 2. Create storage bucket for installers if not exists
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'app-releases',
    'app-releases',
    true,
    524288000, -- 500 MB limit
    array[
        'application/x-msdownload',
        'application/octet-stream',
        'application/x-apple-diskimage',
        'application/zip',
        'application/x-zip-compressed'
    ]
)
on conflict (id) do update set
    public = true,
    file_size_limit = 524288000;

-- 3. Storage bucket RLS policies for app-releases
drop policy if exists "Public can download app releases" on storage.objects;
create policy "Public can download app releases"
    on storage.objects for select
    using (bucket_id = 'app-releases');

drop policy if exists "Authenticated users can upload app releases" on storage.objects;
create policy "Authenticated users can upload app releases"
    on storage.objects for insert
    with check (bucket_id = 'app-releases');

drop policy if exists "Authenticated users can update app releases" on storage.objects;
create policy "Authenticated users can update app releases"
    on storage.objects for update
    using (bucket_id = 'app-releases');

drop policy if exists "Authenticated users can delete app releases" on storage.objects;
create policy "Authenticated users can delete app releases"
    on storage.objects for delete
    using (bucket_id = 'app-releases');

select 'app_releases table and app-releases storage bucket created successfully' as status;


-- #####################################################################
-- PART 7: Web Push device subscriptions
-- (from scripts/setup_web_push_notifications.sql)
-- #####################################################################

-- ==============================================================================
-- WORKNEX: WEB PUSH NOTIFICATIONS & DEVICE SUBSCRIPTION DATABASE SETUP
-- ==============================================================================
-- Purpose:
--   Supports W3C Web Push & native desktop notification delivery on Windows 10/11
--   and macOS (Ventura+ Safari, Chrome, Edge, Firefox).
-- ==============================================================================

-- 1. Create push_subscriptions table
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  platform text default 'windows', -- 'windows' | 'macos' | 'linux' | 'ios' | 'android' | 'other'
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Indexes for instant lookup during notification dispatch
create index if not exists idx_push_subs_employee_id on public.push_subscriptions(employee_id);
create index if not exists idx_push_subs_platform on public.push_subscriptions(platform);

-- 3. Auto-update timestamp trigger
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_push_subs_updated_at on public.push_subscriptions;
create trigger set_push_subs_updated_at
  before update on public.push_subscriptions
  for each row
  execute function public.handle_updated_at();

-- 4. Row Level Security (RLS)
alter table public.push_subscriptions enable row level security;

-- Drop old policies if any exist
drop policy if exists "Users can view their own push subscriptions" on public.push_subscriptions;
drop policy if exists "Users can insert their own push subscriptions" on public.push_subscriptions;
drop policy if exists "Users can update their own push subscriptions" on public.push_subscriptions;
drop policy if exists "Users can delete their own push subscriptions" on public.push_subscriptions;
drop policy if exists "Admins can manage all push subscriptions" on public.push_subscriptions;

-- Policy 1: SELECT
create policy "Users can view their own push subscriptions"
  on public.push_subscriptions for select
  to authenticated
  using (
    employee_id in (
      select id from public.profiles
      where user_id = auth.uid() or id = auth.uid()
    )
    or exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('manager', 'admin', 'super_admin')
    )
  );

-- Policy 2: INSERT
create policy "Users can insert their own push subscriptions"
  on public.push_subscriptions for insert
  to authenticated
  with check (
    employee_id in (
      select id from public.profiles
      where user_id = auth.uid() or id = auth.uid()
    )
    or exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  );

-- Policy 3: UPDATE
create policy "Users can update their own push subscriptions"
  on public.push_subscriptions for update
  to authenticated
  using (
    employee_id in (
      select id from public.profiles
      where user_id = auth.uid() or id = auth.uid()
    )
    or exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  )
  with check (
    employee_id in (
      select id from public.profiles
      where user_id = auth.uid() or id = auth.uid()
    )
  );

-- Policy 4: DELETE
create policy "Users can delete their own push subscriptions"
  on public.push_subscriptions for delete
  to authenticated
  using (
    employee_id in (
      select id from public.profiles
      where user_id = auth.uid() or id = auth.uid()
    )
    or exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  );

-- Verification Query
select 'push_subscriptions table & RLS policies successfully initialized' as status;


-- #####################################################################
-- PART 8: Realtime for notifications, attendance and tasks
-- (from scripts/enable_realtime_replication.sql)
-- #####################################################################

-- Migration: Enable Supabase Realtime Replication for WorkNex
-- Run this in your Supabase SQL Editor if realtime events are not enabled by default.

-- 1. Add tables to supabase_realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'attendance'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
  END IF;
END $$;

-- 2. Verify publication status
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';


-- #####################################################################
-- PART 9: Multi-tenant organisations, per-organisation security and self-service sign-up
-- (from scripts/multitenant_setup.sql)
-- #####################################################################

-- =====================================================================
-- WORKNEX — MULTI-TENANT ORGANISATIONS + SELF-SERVICE SIGN-UP
-- =====================================================================
-- Turns one WorkNex database into many isolated organisations.
--
--   * organizations table; every data table gets an org_id column
--   * org_id is filled in automatically from the signed-in user, and a
--     trigger stops anyone writing into, or moving rows to, another org
--   * every Row-Level Security policy is scoped to the user's own org
--   * names/codes are unique per organisation, not globally
--   * provision_organization(): first sign-in after self-service sign-up
--     creates the organisation, seeds defaults, and makes that user its
--     Super Admin
--   * create_employee_account(): admins can only add people to their own
--     org, and cannot take over an email that belongs to another org
--   * platform_admins: you (the platform owner). Only platform admins can
--     publish desktop installers
--
-- EXISTING DATABASE (already running WorkNex)
--   Run this file once in Supabase → SQL Editor. All existing data is moved
--   into one organisation called "My Organization" (rename it in the app:
--   Settings → Organization), and the earliest Super Admin becomes the
--   platform owner. Safe to re-run.
--
-- NEW DATABASE
--   Use scripts/worknex_complete_setup.sql, which already includes this.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Organisations and platform owners
-- ---------------------------------------------------------------------

create table if not exists public.organizations (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(trim(name)) between 2 and 80),
    slug text not null unique,
    timezone text not null default 'UTC',
    country text,
    logo_url text,
    plan text not null default 'free',
    status text not null default 'active' check (status in ('active', 'suspended')),
    created_by uuid,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

create table if not exists public.platform_admins (
    user_id uuid primary key references auth.users(id) on delete cascade,
    created_at timestamptz default now() not null
);

-- ---------------------------------------------------------------------
-- 2. org_id on every tenant table
-- ---------------------------------------------------------------------

do $mt$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'departments', 'designations', 'attendance', 'attendance_corrections',
    'leave_types', 'leave_requests', 'projects', 'project_members', 'tasks', 'task_comments',
    'standups', 'standup_responses', 'meetings', 'meeting_participants', 'notifications',
    'audit_logs', 'holidays', 'push_subscriptions'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists org_id uuid references public.organizations(id) on delete cascade', t);
    end if;
  end loop;
end
$mt$;

-- ---------------------------------------------------------------------
-- 3. Tenant helpers
-- ---------------------------------------------------------------------

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select org_id from public.profiles where user_id = auth.uid() or id = auth.uid() limit 1;
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

revoke all on function public.current_org_id() from public, anon;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.current_org_id() to authenticated;
grant execute on function public.is_platform_admin() to authenticated;

-- Fills org_id on insert and keeps it fixed afterwards. Writes with no
-- signed-in user (SQL Editor, service role) must pass org_id themselves.
create or replace function public.enforce_org_id()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_org uuid;
begin
  if tg_op = 'UPDATE' then
    if new.org_id is distinct from old.org_id and auth.uid() is not null then
      raise exception 'Records cannot be moved to another organisation' using errcode = '42501';
    end if;
    return new;
  end if;

  if auth.uid() is null or coalesce(current_setting('worknex.provisioning', true), '') = 'on' then
    return new;
  end if;

  v_org := public.current_org_id();
  if v_org is null then
    raise exception 'Your account is not linked to an organisation' using errcode = '42501';
  end if;
  new.org_id := v_org;
  return new;
end;
$$;

revoke all on function public.enforce_org_id() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Move existing (single-organisation) data into one organisation
-- ---------------------------------------------------------------------

do $mt$
declare
  t text;
  v_tables text[] := array[
    'profiles', 'departments', 'designations', 'attendance', 'attendance_corrections',
    'leave_types', 'leave_requests', 'projects', 'project_members', 'tasks', 'task_comments',
    'standups', 'standup_responses', 'meetings', 'meeting_participants', 'notifications',
    'audit_logs', 'holidays', 'push_subscriptions'
  ];
  v_has_orphans boolean := false;
  v_found boolean;
  v_org uuid;
  v_owner uuid;
begin
  foreach t in array v_tables loop
    if to_regclass('public.' || t) is not null then
      execute format('select exists (select 1 from public.%I where org_id is null)', t) into v_found;
      v_has_orphans := v_has_orphans or v_found;
    end if;
  end loop;

  if v_has_orphans then
    select user_id into v_owner from public.profiles
      where role = 'super_admin' and user_id is not null
      order by created_at limit 1;

    select id into v_org from public.organizations order by created_at limit 1;
    if v_org is null then
      insert into public.organizations (name, slug, timezone, created_by)
      values ('My Organization', 'my-organization-' || substr(md5(random()::text), 1, 6), 'Asia/Kolkata', v_owner)
      returning id into v_org;
    end if;

    foreach t in array v_tables loop
      if to_regclass('public.' || t) is not null then
        execute format('update public.%I set org_id = $1 where org_id is null', t) using v_org;
      end if;
    end loop;

    -- The earliest Super Admin of the existing install becomes the platform owner.
    if v_owner is not null and not exists (select 1 from public.platform_admins) then
      insert into public.platform_admins (user_id) values (v_owner) on conflict do nothing;
    end if;
  end if;

  foreach t in array v_tables loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I alter column org_id set default public.current_org_id()', t);
      execute format('alter table public.%I alter column org_id set not null', t);
      execute format('create index if not exists %I on public.%I (org_id)', 'idx_' || t || '_org', t);
      execute format('drop trigger if exists enforce_org_id on public.%I', t);
      execute format('create trigger enforce_org_id before insert or update on public.%I for each row execute function public.enforce_org_id()', t);
    end if;
  end loop;
end
$mt$;

-- ---------------------------------------------------------------------
-- 5. Uniqueness per organisation instead of across the whole database
-- ---------------------------------------------------------------------

do $mt$
declare
  r record;
  pair text[];
begin
  foreach pair slice 1 in array array[
    array['departments', 'name'], array['departments', 'code'],
    array['designations', 'title'],
    array['leave_types', 'name'], array['leave_types', 'code'],
    array['projects', 'code'],
    array['holidays', 'holiday_date']
  ] loop
    if to_regclass('public.' || pair[1]) is null then
      continue;
    end if;
    -- Drop the old single-column unique constraint, whatever it is called.
    for r in
      select c.conname
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.conrelid = ('public.' || pair[1])::regclass
        and c.contype = 'u'
        and array_length(c.conkey, 1) = 1
        and a.attname = pair[2]
    loop
      execute format('alter table public.%I drop constraint %I', pair[1], r.conname);
    end loop;
    execute format('create unique index if not exists %I on public.%I (org_id, %I)',
                   'ux_' || pair[1] || '_org_' || pair[2], pair[1], pair[2]);
  end loop;
end
$mt$;

-- ---------------------------------------------------------------------
-- 6. Row-Level Security: every policy is scoped to the user's organisation
-- ---------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.platform_admins enable row level security;

-- Remove every existing policy on tenant tables before recreating them.
do $mt$
declare
  r record;
begin
  for r in
    select tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in (
        'organizations', 'platform_admins', 'profiles', 'departments', 'designations', 'attendance',
        'attendance_corrections', 'leave_types', 'leave_requests', 'projects', 'project_members',
        'tasks', 'task_comments', 'standups', 'standup_responses', 'meetings', 'meeting_participants',
        'notifications', 'audit_logs', 'holidays', 'push_subscriptions', 'app_releases'
      )
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end
$mt$;

-- Organisations: members see their own; its Super Admin can edit it.
create policy "Org members view their organisation"
  on public.organizations for select to authenticated
  using (id = (select public.current_org_id()));

create policy "Org super admin updates their organisation"
  on public.organizations for update to authenticated
  using (id = (select public.current_org_id()) and public.is_super_admin())
  with check (id = (select public.current_org_id()));

-- Platform admins: you can only see whether you are one.
create policy "Platform admins view own row"
  on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

-- Profiles
create policy "Profiles viewable within organisation"
  on public.profiles for select to authenticated
  using (org_id = (select public.current_org_id()));

create policy "Profiles updatable by self or org admin"
  on public.profiles for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (user_id = auth.uid() or id = auth.uid() or public.is_admin())
  );

create policy "Profiles insertable by org admin or self"
  on public.profiles for insert to authenticated
  with check (
    org_id = (select public.current_org_id())
    and (public.is_admin() or user_id = auth.uid())
  );

create policy "Profiles deletable by org super admin"
  on public.profiles for delete to authenticated
  using (org_id = (select public.current_org_id()) and public.is_super_admin());

-- Reference data: departments, designations, leave types, holidays
create policy "Departments viewable within organisation"
  on public.departments for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Departments manageable by org admin"
  on public.departments for all to authenticated
  using (org_id = (select public.current_org_id()) and public.is_admin());

create policy "Designations viewable within organisation"
  on public.designations for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Designations manageable by org admin"
  on public.designations for all to authenticated
  using (org_id = (select public.current_org_id()) and public.is_admin());

create policy "Leave types viewable within organisation"
  on public.leave_types for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Leave types manageable by org admin"
  on public.leave_types for all to authenticated
  using (org_id = (select public.current_org_id()) and public.is_admin());

create policy "Holidays viewable within organisation"
  on public.holidays for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Holidays manageable by org admin"
  on public.holidays for all to authenticated
  using (org_id = (select public.current_org_id()) and public.is_admin());

-- Attendance
create policy "Attendance viewable by owner or org manager"
  on public.attendance for select to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  );
create policy "Attendance insertable by owner or org admin"
  on public.attendance for insert to authenticated
  with check (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_admin())
  );
create policy "Attendance updatable by owner or org admin"
  on public.attendance for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_admin())
  );

-- Attendance corrections
create policy "Attendance corrections viewable by owner or org manager"
  on public.attendance_corrections for select to authenticated
  using (
    org_id = (select public.current_org_id())
    and (
      employee_id = (select public.current_profile_id())
      or requested_by = (select public.current_profile_id())
      or public.is_manager()
    )
  );
create policy "Attendance corrections insertable by employee"
  on public.attendance_corrections for insert to authenticated
  with check (
    org_id = (select public.current_org_id())
    and (
      requested_by = (select public.current_profile_id())
      or employee_id = (select public.current_profile_id())
      or public.is_admin()
    )
  );
create policy "Attendance corrections reviewable by org manager"
  on public.attendance_corrections for update to authenticated
  using (org_id = (select public.current_org_id()) and public.is_manager());

-- Leave requests
create policy "Leave requests viewable by owner or org manager"
  on public.leave_requests for select to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  );
create policy "Leave requests insertable by owner or org admin"
  on public.leave_requests for insert to authenticated
  with check (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_admin())
  );
create policy "Leave requests updatable by org manager or own pending"
  on public.leave_requests for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (public.is_manager() or (employee_id = (select public.current_profile_id()) and status = 'pending'))
  );

-- Projects and members
create policy "Projects viewable within organisation"
  on public.projects for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Projects manageable by org manager"
  on public.projects for all to authenticated
  using (org_id = (select public.current_org_id()) and public.is_manager());

create policy "Project members viewable within organisation"
  on public.project_members for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Project members manageable by org manager"
  on public.project_members for all to authenticated
  using (org_id = (select public.current_org_id()) and public.is_manager());

-- Tasks and comments
create policy "Tasks viewable within organisation"
  on public.tasks for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Tasks insertable within organisation"
  on public.tasks for insert to authenticated
  with check (org_id = (select public.current_org_id()));
create policy "Tasks updatable by assignee, reporter or org manager"
  on public.tasks for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (
      assignee_id = (select public.current_profile_id())
      or reporter_id = (select public.current_profile_id())
      or public.is_manager()
    )
  );
create policy "Tasks deletable by reporter or org manager"
  on public.tasks for delete to authenticated
  using (
    org_id = (select public.current_org_id())
    and (reporter_id = (select public.current_profile_id()) or public.is_manager())
  );

create policy "Task comments viewable within organisation"
  on public.task_comments for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Task comments insertable by author"
  on public.task_comments for insert to authenticated
  with check (org_id = (select public.current_org_id()) and employee_id = (select public.current_profile_id()));
create policy "Task comments deletable by author or org admin"
  on public.task_comments for delete to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_admin())
  );

-- Standups and responses
create policy "Standups viewable within organisation"
  on public.standups for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Standups insertable by org manager or creator"
  on public.standups for insert to authenticated
  with check (
    org_id = (select public.current_org_id())
    and (public.is_manager() or created_by = (select public.current_profile_id()))
  );
create policy "Standups updatable by org manager or creator"
  on public.standups for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (public.is_manager() or created_by = (select public.current_profile_id()))
  )
  with check (
    org_id = (select public.current_org_id())
    and (public.is_manager() or created_by = (select public.current_profile_id()))
  );
create policy "Standups deletable by org manager"
  on public.standups for delete to authenticated
  using (org_id = (select public.current_org_id()) and public.is_manager());

create policy "Standup responses viewable within organisation"
  on public.standup_responses for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Standup responses insertable by employee or org manager"
  on public.standup_responses for insert to authenticated
  with check (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  );
create policy "Standup responses updatable by employee or org manager"
  on public.standup_responses for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  )
  with check (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  );

-- Meetings and participants
create policy "Meetings viewable within organisation"
  on public.meetings for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Meetings insertable within organisation"
  on public.meetings for insert to authenticated
  with check (org_id = (select public.current_org_id()));
create policy "Meetings updatable by creator or org manager"
  on public.meetings for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (created_by = (select public.current_profile_id()) or public.is_manager())
  )
  with check (org_id = (select public.current_org_id()));
create policy "Meetings deletable by creator or org manager"
  on public.meetings for delete to authenticated
  using (
    org_id = (select public.current_org_id())
    and (created_by = (select public.current_profile_id()) or public.is_manager())
  );

create policy "Meeting participants viewable within organisation"
  on public.meeting_participants for select to authenticated
  using (org_id = (select public.current_org_id()));
create policy "Meeting participants insertable within organisation"
  on public.meeting_participants for insert to authenticated
  with check (org_id = (select public.current_org_id()));
create policy "Meeting participants updatable by self, host or org manager"
  on public.meeting_participants for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (
      employee_id = (select public.current_profile_id())
      or meeting_id in (select id from public.meetings where created_by = (select public.current_profile_id()))
      or public.is_manager()
    )
  )
  with check (org_id = (select public.current_org_id()));
create policy "Meeting participants deletable by self, host or org manager"
  on public.meeting_participants for delete to authenticated
  using (
    org_id = (select public.current_org_id())
    and (
      employee_id = (select public.current_profile_id())
      or meeting_id in (select id from public.meetings where created_by = (select public.current_profile_id()))
      or public.is_manager()
    )
  );

-- Notifications
create policy "Notifications viewable by owner or org manager"
  on public.notifications for select to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  );
create policy "Notifications insertable within organisation"
  on public.notifications for insert to authenticated
  with check (org_id = (select public.current_org_id()));
create policy "Notifications updatable by owner or org manager"
  on public.notifications for update to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_manager())
  );
create policy "Notifications deletable by owner or org admin"
  on public.notifications for delete to authenticated
  using (
    org_id = (select public.current_org_id())
    and (employee_id = (select public.current_profile_id()) or public.is_admin())
  );

-- Audit logs
create policy "Audit logs viewable by org admin"
  on public.audit_logs for select to authenticated
  using (org_id = (select public.current_org_id()) and public.is_admin());

-- Push subscriptions (device registrations)
do $mt$
begin
  if to_regclass('public.push_subscriptions') is not null then
    execute $p$
      create policy "Push subscriptions viewable by owner or org manager"
        on public.push_subscriptions for select to authenticated
        using (
          org_id = (select public.current_org_id())
          and (employee_id = (select public.current_profile_id()) or public.is_manager())
        )$p$;
    execute $p$
      create policy "Push subscriptions insertable by owner or org admin"
        on public.push_subscriptions for insert to authenticated
        with check (
          org_id = (select public.current_org_id())
          and (employee_id = (select public.current_profile_id()) or public.is_admin())
        )$p$;
    execute $p$
      create policy "Push subscriptions updatable by owner"
        on public.push_subscriptions for update to authenticated
        using (
          org_id = (select public.current_org_id())
          and (employee_id = (select public.current_profile_id()) or public.is_admin())
        )
        with check (org_id = (select public.current_org_id()) and employee_id = (select public.current_profile_id()))$p$;
    execute $p$
      create policy "Push subscriptions deletable by owner or org admin"
        on public.push_subscriptions for delete to authenticated
        using (
          org_id = (select public.current_org_id())
          and (employee_id = (select public.current_profile_id()) or public.is_admin())
        )$p$;
  end if;
end
$mt$;

-- Desktop installers are shared by every organisation: anyone can read,
-- only platform admins can publish.
do $mt$
begin
  if to_regclass('public.app_releases') is not null then
    execute $p$
      create policy "App releases are public"
        on public.app_releases for select using (true)$p$;
    execute $p$
      create policy "Platform admins manage app releases"
        on public.app_releases for all to authenticated
        using (public.is_platform_admin())
        with check (public.is_platform_admin())$p$;
  end if;

  if to_regclass('storage.objects') is not null then
    drop policy if exists "Public can download app releases" on storage.objects;
    drop policy if exists "Authenticated users can upload app releases" on storage.objects;
    drop policy if exists "Authenticated users can update app releases" on storage.objects;
    drop policy if exists "Authenticated users can delete app releases" on storage.objects;
    drop policy if exists "Platform admins upload app releases" on storage.objects;
    drop policy if exists "Platform admins update app releases" on storage.objects;
    drop policy if exists "Platform admins delete app releases" on storage.objects;

    create policy "Public can download app releases"
      on storage.objects for select using (bucket_id = 'app-releases');
    create policy "Platform admins upload app releases"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'app-releases' and public.is_platform_admin());
    create policy "Platform admins update app releases"
      on storage.objects for update to authenticated
      using (bucket_id = 'app-releases' and public.is_platform_admin());
    create policy "Platform admins delete app releases"
      on storage.objects for delete to authenticated
      using (bucket_id = 'app-releases' and public.is_platform_admin());
  end if;
end
$mt$;

-- ---------------------------------------------------------------------
-- 7. Profile role guard: allow the one-time Super Admin of a new org
-- ---------------------------------------------------------------------

create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_is_admin boolean;
  v_is_super boolean;
begin
  if auth.uid() is null or coalesce(current_setting('worknex.provisioning', true), '') = 'on' then
    return new;
  end if;

  v_is_admin := public.is_admin();
  v_is_super := public.is_super_admin();

  if tg_op = 'INSERT' then
    if exists (select 1 from public.profiles p where p.id = new.id and p.role = new.role) then
      return new;
    end if;
    if new.role <> 'employee' and not v_is_admin then
      raise exception 'Not allowed to create a profile with role %', new.role using errcode = '42501';
    end if;
    if new.role = 'super_admin' and not v_is_super then
      raise exception 'Only a Super Admin can create Super Admin accounts' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role then
    if not v_is_admin then
      raise exception 'Only admins can change roles' using errcode = '42501';
    end if;
    if (new.role = 'super_admin' or old.role = 'super_admin') and not v_is_super then
      raise exception 'Only a Super Admin can grant or remove the Super Admin role' using errcode = '42501';
    end if;
  end if;

  if not v_is_admin and (
       new.user_id is distinct from old.user_id
    or new.employment_status is distinct from old.employment_status
  ) then
    raise exception 'Not allowed to change account status or login link' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_profile_privileges() from public, anon, authenticated;

drop trigger if exists guard_profile_privileges on public.profiles;
create trigger guard_profile_privileges
  before insert or update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- ---------------------------------------------------------------------
-- 8. Default data for a new organisation
-- ---------------------------------------------------------------------

create or replace function public.seed_org_defaults(p_org uuid, p_timezone text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.departments (org_id, name, code, description) values
    (p_org, 'Engineering', 'ENG', 'Software development and technical infrastructure'),
    (p_org, 'Product & Design', 'PRD', 'Product management and UI/UX design'),
    (p_org, 'Marketing', 'MKT', 'Brand growth and market campaigns'),
    (p_org, 'Human Resources', 'HR', 'Talent acquisition, employee care and operations'),
    (p_org, 'Finance', 'FIN', 'Financial planning and payroll'),
    (p_org, 'Operations', 'OPS', 'Business administration and internal processes')
  on conflict do nothing;

  insert into public.designations (org_id, title, department_id, level)
  select p_org, d.title, (select id from public.departments where org_id = p_org and name = d.dept), d.level
  from (values
    ('Founder & CEO', 'Operations', 'Executive'),
    ('Engineering Lead', 'Engineering', 'Lead'),
    ('Senior Software Engineer', 'Engineering', 'Senior'),
    ('Software Engineer', 'Engineering', 'Mid'),
    ('QA Engineer', 'Engineering', 'Mid'),
    ('Product Manager', 'Product & Design', 'Lead'),
    ('UI/UX Designer', 'Product & Design', 'Mid'),
    ('Marketing Executive', 'Marketing', 'Mid'),
    ('HR Manager', 'Human Resources', 'Lead'),
    ('Accountant', 'Finance', 'Mid')
  ) as d(title, dept, level)
  on conflict do nothing;

  insert into public.leave_types (org_id, name, code, default_days, is_paid, description) values
    (p_org, 'Casual Leave', 'CL', 12, true, 'Paid casual leave for personal matters'),
    (p_org, 'Sick Leave', 'SL', 8, true, 'Paid leave for medical recovery'),
    (p_org, 'Earned Leave', 'EL', 15, true, 'Accrued annual vacation leave'),
    (p_org, 'Compensatory Off', 'CO', 0, true, 'Time off for working weekends or overtime'),
    (p_org, 'Unpaid Leave', 'LWP', 0, false, 'Leave without pay')
  on conflict do nothing;

  -- National holidays for organisations in India; others add their own.
  if p_timezone in ('Asia/Kolkata', 'Asia/Calcutta') then
    insert into public.holidays (org_id, name, holiday_date, is_optional, description, year) values
      (p_org, 'Republic Day', '2026-01-26', false, 'National holiday', 2026),
      (p_org, 'Holi', '2026-03-04', false, 'Festival of colours', 2026),
      (p_org, 'Independence Day', '2026-08-15', false, 'National holiday', 2026),
      (p_org, 'Gandhi Jayanti', '2026-10-02', false, 'National holiday', 2026),
      (p_org, 'Dussehra', '2026-10-20', false, 'Festival', 2026),
      (p_org, 'Diwali', '2026-11-08', false, 'Festival of lights', 2026),
      (p_org, 'Christmas Day', '2026-12-25', false, 'Christmas', 2026)
    on conflict do nothing;
  end if;
end;
$$;

revoke all on function public.seed_org_defaults(uuid, text) from public, anon, authenticated;

create or replace function public.make_org_slug(p_name text)
returns text
language sql
volatile
as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g')), ''), 'org')
         || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);
$$;

-- ---------------------------------------------------------------------
-- 9. Self-service sign-up: create the organisation on first sign-in
-- ---------------------------------------------------------------------
-- Called by the app right after a new user signs in for the first time
-- (after confirming their email). Creates the organisation, seeds
-- defaults and makes the caller its Super Admin. Does nothing if the
-- caller already belongs to an organisation.

create or replace function public.provision_organization(
  p_org_name text,
  p_full_name text default null,
  p_timezone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_meta jsonb;
  v_name text;
  v_tz text;
  v_org uuid;
  v_existing uuid;
begin
  if v_uid is null then
    raise exception 'Sign in to create an organisation' using errcode = '42501';
  end if;

  select org_id into v_existing from public.profiles where user_id = v_uid or id = v_uid limit 1;
  if v_existing is not null then
    return jsonb_build_object('success', true, 'org_id', v_existing, 'created', false);
  end if;

  select email, email_confirmed_at, coalesce(raw_user_meta_data, '{}'::jsonb)
    into v_email, v_confirmed, v_meta
  from auth.users where id = v_uid;

  if v_confirmed is null then
    raise exception 'Confirm your email address before creating an organisation' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where lower(email) = lower(v_email)) then
    raise exception 'This email already belongs to an organisation' using errcode = '23505';
  end if;
  if p_org_name is null or length(trim(p_org_name)) < 2 or length(trim(p_org_name)) > 80 then
    raise exception 'Organisation name must be 2 to 80 characters';
  end if;

  v_name := coalesce(nullif(trim(p_full_name), ''), nullif(trim(v_meta->>'full_name'), ''), split_part(v_email, '@', 1));
  v_tz := coalesce(nullif(trim(p_timezone), ''), 'UTC');

  perform set_config('worknex.provisioning', 'on', true);

  insert into public.organizations (name, slug, timezone, created_by)
  values (trim(p_org_name), public.make_org_slug(p_org_name), v_tz, v_uid)
  returning id into v_org;

  perform public.seed_org_defaults(v_org, v_tz);

  insert into public.profiles (
    id, user_id, org_id, email, full_name, role, department_id, designation_id,
    employment_status, joining_date, work_location
  ) values (
    v_uid, v_uid, v_org, lower(v_email), v_name, 'super_admin',
    (select id from public.departments where org_id = v_org and name = 'Operations'),
    (select id from public.designations where org_id = v_org and title = 'Founder & CEO'),
    'active', current_date, 'Headquarters'
  );

  perform set_config('worknex.provisioning', 'off', true);

  return jsonb_build_object('success', true, 'org_id', v_org, 'created', true);
end;
$$;

revoke all on function public.provision_organization(text, text, text) from public, anon;
grant execute on function public.provision_organization(text, text, text) to authenticated;

-- The signed-in user's organisation, for the app header and settings.
create or replace function public.get_my_workspace()
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select jsonb_build_object(
    'organization', (
      select jsonb_build_object('id', o.id, 'name', o.name, 'slug', o.slug, 'timezone', o.timezone,
                                'country', o.country, 'logo_url', o.logo_url, 'plan', o.plan, 'status', o.status)
      from public.organizations o where o.id = public.current_org_id()
    ),
    'is_platform_admin', public.is_platform_admin()
  );
$$;

revoke all on function public.get_my_workspace() from public, anon;
grant execute on function public.get_my_workspace() to authenticated;

-- ---------------------------------------------------------------------
-- 10. Employee onboarding, scoped to the admin's organisation
-- ---------------------------------------------------------------------

drop function if exists public.create_employee_account(text, text, text, text, text, text, text);

create or replace function public.create_employee_account(
  p_email text,
  p_password text,
  p_full_name text,
  p_role text default 'employee',
  p_department_name text default null,
  p_designation_title text default 'Software Engineer',
  p_phone text default null,
  p_work_location text default 'Office'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_org uuid;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user_id uuid;
  v_existing_org uuid;
  v_dept_id uuid;
  v_dept_code text;
  v_desig_id uuid;
  v_meta jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can create employee accounts' using errcode = '42501';
  end if;
  v_org := public.current_org_id();
  if v_org is null then
    raise exception 'Your account is not linked to an organisation' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('employee', 'manager', 'admin', 'super_admin') then
    raise exception 'Invalid role: %', p_role;
  end if;
  if p_role = 'super_admin' and not public.is_super_admin() then
    raise exception 'Only a Super Admin can create Super Admin accounts' using errcode = '42501';
  end if;
  if v_email = '' then
    raise exception 'Email is required';
  end if;
  if p_password is null or length(trim(p_password)) < 6 then
    raise exception 'Password must be at least 6 characters';
  end if;
  if p_full_name is null or trim(p_full_name) = '' then
    raise exception 'Full Name is required';
  end if;

  -- Never touch a login that belongs to another organisation (or to someone
  -- who signed up and is still setting up their own organisation).
  select id into v_user_id from auth.users where lower(email) = v_email;
  select org_id into v_existing_org from public.profiles where lower(email) = v_email limit 1;
  if v_existing_org is not null and v_existing_org <> v_org then
    raise exception 'This email is already registered with another organisation' using errcode = '23505';
  end if;
  if v_user_id is not null and v_existing_org is null then
    raise exception 'This email is already registered with WorkNex' using errcode = '23505';
  end if;

  -- Department (within this organisation)
  if p_department_name is not null and trim(p_department_name) <> '' then
    select id into v_dept_id from public.departments
      where org_id = v_org and lower(name) = lower(trim(p_department_name)) limit 1;
    if v_dept_id is null then
      v_dept_code := upper(regexp_replace(trim(p_department_name), '[^a-zA-Z0-9]', '', 'g'));
      v_dept_code := coalesce(nullif(substring(v_dept_code from 1 for 6), ''), 'DEPT');
      insert into public.departments (org_id, name, code)
      values (v_org, trim(p_department_name), v_dept_code || '-' || floor(random() * 900 + 100)::text)
      returning id into v_dept_id;
    end if;
  end if;

  -- Designation (within this organisation)
  if p_designation_title is not null and trim(p_designation_title) <> '' then
    select id into v_desig_id from public.designations
      where org_id = v_org and lower(title) = lower(trim(p_designation_title)) limit 1;
    if v_desig_id is null then
      insert into public.designations (org_id, title, department_id, level)
      values (v_org, trim(p_designation_title), v_dept_id, 'Mid')
      returning id into v_desig_id;
    end if;
  end if;

  v_meta := jsonb_build_object('full_name', trim(p_full_name), 'designation_title', coalesce(p_designation_title, 'Software Engineer'));

  if v_user_id is not null then
    -- Existing member of this organisation: reset their temporary password.
    update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
        raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || v_meta || '{"password_changed": false}'::jsonb,
        updated_at = now()
    where id = v_user_id;
  else
    v_user_id := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated',
      v_email, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, v_meta, now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, identity_data, provider, provider_id, created_at, updated_at)
    values (gen_random_uuid(), v_user_id, jsonb_build_object('sub', v_user_id::text, 'email', v_email),
            'email', v_user_id::text, now(), now());
  end if;

  insert into public.profiles (
    id, user_id, org_id, email, full_name, role, department_id, designation_id,
    phone, work_location, employment_status, joining_date
  ) values (
    v_user_id, v_user_id, v_org, v_email, trim(p_full_name), p_role, v_dept_id, v_desig_id,
    p_phone, p_work_location, 'active', current_date
  )
  on conflict (email) do update
  set user_id = v_user_id,
      full_name = trim(p_full_name),
      role = p_role,
      department_id = coalesce(v_dept_id, public.profiles.department_id),
      designation_id = coalesce(v_desig_id, public.profiles.designation_id),
      phone = coalesce(p_phone, public.profiles.phone),
      work_location = coalesce(p_work_location, public.profiles.work_location),
      updated_at = now();

  return jsonb_build_object(
    'success', true, 'user_id', v_user_id, 'email', v_email,
    'department_id', v_dept_id, 'designation_id', v_desig_id
  );
end;
$$;

revoke all on function public.create_employee_account(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_employee_account(text, text, text, text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 11. Platform owner bootstrap (used by the complete setup script)
-- ---------------------------------------------------------------------
-- Creates (or repairs) the platform owner's login, their organisation and
-- their platform-admin rights. Only callable from the SQL Editor.

create or replace function public.bootstrap_platform_owner(
  p_email text,
  p_password text,
  p_full_name text,
  p_org_name text default 'WorkNex'
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_uid uuid;
  v_org uuid;
begin
  if auth.uid() is not null then
    raise exception 'Run this from the Supabase SQL Editor' using errcode = '42501';
  end if;
  if v_email = '' or length(coalesce(p_password, '')) < 8 or p_password = 'ChangeMe@2026!' then
    raise exception 'Edit the CONFIG block at the top: set your admin_email and a new admin_password (8+ characters)';
  end if;

  select org_id into v_org from public.profiles where lower(email) = v_email limit 1;
  if v_org is null then
    insert into public.organizations (name, slug, timezone)
    values (coalesce(nullif(trim(p_org_name), ''), 'WorkNex'), public.make_org_slug(coalesce(p_org_name, 'WorkNex')), 'Asia/Kolkata')
    returning id into v_org;
    perform public.seed_org_defaults(v_org, 'Asia/Kolkata');
  end if;

  select id into v_uid from auth.users where lower(email) = v_email;
  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
      v_email, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', p_full_name, 'password_changed', true), now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, identity_data, provider, provider_id, created_at, updated_at)
    values (gen_random_uuid(), v_uid, jsonb_build_object('sub', v_uid::text, 'email', v_email),
            'email', v_uid::text, now(), now());
  else
    update auth.users
    set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    where id = v_uid;
  end if;

  insert into public.profiles (
    id, user_id, org_id, email, full_name, role, department_id, designation_id,
    employment_status, joining_date, work_location, avatar_url
  ) values (
    v_uid, v_uid, v_org, v_email, coalesce(nullif(trim(p_full_name), ''), 'Platform Owner'), 'super_admin',
    (select id from public.departments where org_id = v_org and name = 'Operations'),
    (select id from public.designations where org_id = v_org and title = 'Founder & CEO'),
    'active', current_date, 'Headquarters', '/icon.png'
  )
  on conflict (email) do update
  set role = 'super_admin', user_id = v_uid, updated_at = now();

  update public.organizations set created_by = coalesce(created_by, v_uid) where id = v_org;
  insert into public.platform_admins (user_id) values (v_uid) on conflict do nothing;
  return v_uid;
end;
$$;

revoke all on function public.bootstrap_platform_owner(text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 12. Grants
-- ---------------------------------------------------------------------

-- Organisation admins may edit only the presentational columns; plan, status
-- and slug are managed by the platform owner.
revoke all on public.organizations from anon, authenticated;
revoke all on public.platform_admins from anon, authenticated;
grant select on public.organizations to authenticated;
grant update (name, timezone, country, logo_url, updated_at) on public.organizations to authenticated;
grant select on public.platform_admins to authenticated;

notify pgrst, 'reload schema';

select
  (select count(*) from public.organizations) as organizations,
  (select count(*) from public.platform_admins) as platform_admins,
  (select count(*) from public.profiles where org_id is null) as profiles_without_org;


-- #####################################################################
-- PLATFORM OWNER
-- #####################################################################
select public.bootstrap_platform_owner(admin_email, admin_password, admin_name, org_name) as platform_owner_id
from worknex_setup_config;

-- #####################################################################
-- DONE
-- #####################################################################
drop table if exists worknex_setup_config;
notify pgrst, 'reload schema';
select 'WorkNex database setup complete' as status;
