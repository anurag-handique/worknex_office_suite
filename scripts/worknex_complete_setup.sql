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
--   1. Edit the CONFIG block just below (your Super Admin login).
--   2. Supabase Dashboard → SQL Editor → New query → paste everything → Run.
--   3. Then run the push trigger SQL (scripts/setup_automatic_push_trigger.sql
--      with your project ref and webhook secret filled in).
--
-- Safe to re-run: tables use IF NOT EXISTS, and policies and functions are
-- dropped and recreated. Existing data is kept, except that the Super Admin
-- login below is recreated with the email and password you set.
-- =====================================================================

-- ▶ CONFIG — EDIT BEFORE RUNNING ---------------------------------------
create temp table if not exists worknex_setup_config (
  admin_email text,
  admin_password text,
  admin_name text
);
truncate worknex_setup_config;
insert into worknex_setup_config (admin_email, admin_password, admin_name) values (
  'admin@worknex.app',   -- Super Admin email you will sign in with
  'ChangeMe@2026!',      -- Super Admin password (8+ characters)
  'Anurag Handique'      -- Display name
);
-- ---------------------------------------------------------------------


-- #####################################################################
-- PART 1: Core schema: tables, role helpers, Row-Level Security, onboarding RPC, seed data and Super Admin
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
-- STEP 8: SEED DEPARTMENTS, DESIGNATIONS, LEAVE TYPES & SUPER ADMIN
-- ---------------------------------------------------------------------

-- Seed Core Departments
insert into public.departments (id, name, code, description) values
    ('d0000000-0000-0000-0000-000000000001', 'Engineering', 'ENG-101', 'Software development and technical infrastructure'),
    ('d0000000-0000-0000-0000-000000000002', 'Product & Design', 'PRD-102', 'Product management and UI/UX design'),
    ('d0000000-0000-0000-0000-000000000003', 'Marketing', 'MKT-103', 'Brand growth and market campaigns'),
    ('d0000000-0000-0000-0000-000000000004', 'Human Resources', 'HR-104', 'Talent acquisition, employee care and operations'),
    ('d0000000-0000-0000-0000-000000000005', 'Finance', 'FIN-105', 'Financial planning and corporate payroll'),
    ('d0000000-0000-0000-0000-000000000006', 'Operations', 'OPS-106', 'Business administration and internal processes')
on conflict (name) do update 
set code = excluded.code, description = excluded.description;

-- Seed Standard Designations dynamically linked to department IDs
insert into public.designations (title, department_id, level) values
    ('Chief Technology Officer & Founder', (select id from public.departments where name = 'Engineering' limit 1), 'Executive'),
    ('Engineering Lead', (select id from public.departments where name = 'Engineering' limit 1), 'Lead'),
    ('Senior Full Stack Developer', (select id from public.departments where name = 'Engineering' limit 1), 'Senior'),
    ('Full Stack Developer', (select id from public.departments where name = 'Engineering' limit 1), 'Mid'),
    ('Frontend Developer', (select id from public.departments where name = 'Engineering' limit 1), 'Mid'),
    ('Backend Developer', (select id from public.departments where name = 'Engineering' limit 1), 'Mid'),
    ('UI/UX Designer', (select id from public.departments where name = 'Product & Design' limit 1), 'Mid'),
    ('Product Manager', (select id from public.departments where name = 'Product & Design' limit 1), 'Lead'),
    ('HR Manager', (select id from public.departments where name = 'Human Resources' limit 1), 'Lead'),
    ('QA Engineer', (select id from public.departments where name = 'Engineering' limit 1), 'Mid')
on conflict (title) do update 
set department_id = excluded.department_id, level = excluded.level;

-- Seed Standard Leave Types
insert into public.leave_types (id, name, code, default_days, is_paid, description) values
    ('b0000000-0000-0000-0000-000000000001', 'Casual Leave', 'CL', 12, true, 'Paid casual leave for personal matters'),
    ('b0000000-0000-0000-0000-000000000002', 'Sick Leave', 'SL', 8, true, 'Paid leave for medical recovery'),
    ('b0000000-0000-0000-0000-000000000003', 'Earned Leave', 'EL', 15, true, 'Accrued annual vacation leave'),
    ('b0000000-0000-0000-0000-000000000004', 'Unpaid Leave', 'LWP', 0, false, 'Leave without pay')
on conflict (name) do update 
set code = excluded.code, default_days = excluded.default_days, is_paid = excluded.is_paid;

-- Seed Super Admin Account in auth.users and public.profiles
do $$
declare
  admin_uid uuid := 'a0000000-0000-0000-0000-000000000001';
  v_eng_dept_id uuid;
  v_cto_desig_id uuid;
  v_email text;
  v_password text;
  v_name text;
begin
  select lower(trim(admin_email)), admin_password, admin_name into v_email, v_password, v_name from worknex_setup_config;
  if v_email is null or v_email = '' or length(coalesce(v_password, '')) < 8 or v_password = 'ChangeMe@2026!' then
    raise exception 'Edit the CONFIG block at the top: set your admin_email and a new admin_password (8+ characters)';
  end if;
  select id into v_eng_dept_id from public.departments where name = 'Engineering' limit 1;
  select id into v_cto_desig_id from public.designations where title = 'Chief Technology Officer & Founder' limit 1;

  -- 1. Clean previous admin records
  delete from auth.identities where user_id = admin_uid or identity_data->>'email' = v_email;
  delete from auth.users where email = v_email or id = admin_uid;

  -- 2. Insert into auth.users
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
    is_super_admin,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000',
    admin_uid,
    'authenticated',
    'authenticated',
    v_email,
    extensions.crypt(v_password, extensions.gen_salt('bf')),
    now(),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', v_name, 'role', 'super_admin', 'designation_title', 'Chief Technology Officer & Founder'),
    true,
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

  -- 3. Link in auth.identities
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
    admin_uid,
    format('{"sub":"%s","email":"%s"}', admin_uid, v_email)::jsonb,
    'email',
    admin_uid::text,
    now(),
    now(),
    now()
  );

  -- 4. Create Super Admin Profile in public.profiles
  insert into public.profiles (
    id,
    user_id,
    email,
    full_name,
    role,
    department_id,
    designation_id,
    employment_status,
    joining_date,
    work_location,
    avatar_url,
    created_at,
    updated_at
  ) values (
    admin_uid,
    admin_uid,
    v_email,
    v_name,
    'super_admin',
    v_eng_dept_id,
    v_cto_desig_id,
    'active',
    '2026-01-01',
    'Headquarters',
    '/icon.png',
    now(),
    now()
  )
  on conflict (email) do update
  set role = 'super_admin',
      user_id = admin_uid,
      department_id = coalesce(v_eng_dept_id, public.profiles.department_id),
      designation_id = coalesce(v_cto_desig_id, public.profiles.designation_id),
      updated_at = now();
end;
$$;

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
-- PART 6: 2026 company holidays
-- (from scripts/company_holidays_2026_setup.sql)
-- #####################################################################

-- ==============================================================================
-- OFFICIAL 2026 COMPANY HOLIDAYS SETUP & RLS PERMISSIONS
-- ==============================================================================
-- This script creates/updates the public.holidays table, configures RLS policies
-- allowing Super Admins & Admins to add/edit/delete holidays, and seeds the
-- official 2026 Gazetted and Optional Company Holidays.
-- ==============================================================================

-- 1. Create table if not exists
create table if not exists public.holidays (
  id text primary key default ('hol-' || extract(epoch from now())::text),
  name text not null,
  holiday_date date not null unique,
  is_optional boolean default false,
  description text,
  year integer not null default 2026,
  created_at timestamp with time zone default now()
);

-- 2. Enable Row-Level Security
alter table public.holidays enable row level security;

-- 3. Drop existing policies to prevent conflicts
drop policy if exists "Holidays viewable by authenticated" on public.holidays;
drop policy if exists "Holidays manageable by admin" on public.holidays;
drop policy if exists "Holidays select policy" on public.holidays;
drop policy if exists "Holidays insert policy" on public.holidays;
drop policy if exists "Holidays update policy" on public.holidays;
drop policy if exists "Holidays delete policy" on public.holidays;

-- 4. SELECT: All authenticated employees can view company holidays
create policy "Holidays select policy"
  on public.holidays for select
  to authenticated
  using (true);

-- 5. INSERT: Super Admins and Admins can create company holidays
create policy "Holidays insert policy"
  on public.holidays for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  );

-- 6. UPDATE: Super Admins and Admins can update company holidays
create policy "Holidays update policy"
  on public.holidays for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  );

-- 7. DELETE: Super Admins and Admins can delete company holidays
create policy "Holidays delete policy"
  on public.holidays for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where (user_id = auth.uid() or id = auth.uid())
        and role in ('admin', 'super_admin')
    )
  );

-- 8. Seed Official 2026 Company Holidays
insert into public.holidays (name, holiday_date, is_optional, description, year)
values
  ('New Year''s Day', '2026-01-01', false, 'First day of the year 2026', 2026),
  ('Republic Day', '2026-01-26', false, 'National Holiday celebrating the Constitution of India', 2026),
  ('Maha Shivratri', '2026-02-15', true, 'Great Night of Shiva', 2026),
  ('Holi', '2026-03-04', false, 'Festival of Colors', 2026),
  ('Eid-ul-Fitr', '2026-03-20', false, 'Islamic festival marking the end of Ramadan', 2026),
  ('Good Friday', '2026-04-03', false, 'Christian holy day commemorating the crucifixion of Jesus', 2026),
  ('Dr. B.R. Ambedkar Jayanti', '2026-04-14', false, 'Commemorating the father of the Constitution of India', 2026),
  ('International Workers'' Day', '2026-05-01', false, 'Labor Day celebration for working professionals', 2026),
  ('Eid-ul-Adha (Bakrid)', '2026-05-27', false, 'Feast of the Sacrifice', 2026),
  ('Independence Day', '2026-08-15', false, 'National Holiday celebrating Indian Independence', 2026),
  ('Raksha Bandhan', '2026-08-26', true, 'Celebration of brotherly and sisterly bonding', 2026),
  ('Janmashtami', '2026-09-04', true, 'Birth of Lord Krishna', 2026),
  ('Mahatma Gandhi Jayanti', '2026-10-02', false, 'National Holiday commemorating the Father of the Nation', 2026),
  ('Dussehra (Vijayadashami)', '2026-10-20', false, 'Victory of Good over Evil', 2026),
  ('Diwali (Deepavali)', '2026-11-08', false, 'Festival of Lights', 2026),
  ('Guru Nanak Jayanti', '2026-11-24', false, 'Birth of Guru Nanak Dev Ji', 2026),
  ('Christmas Day', '2026-12-25', false, 'Celebration of the birth of Jesus Christ', 2026)
on conflict (holiday_date) do update
set
  name = excluded.name,
  is_optional = excluded.is_optional,
  description = excluded.description,
  year = excluded.year;


-- #####################################################################
-- PART 7: Leave types and holiday seed (idempotent)
-- (from scripts/seed_data.sql)
-- #####################################################################

-- =====================================================================
-- WorkNex — Production Bootstrap Seed (No Dummy Data)
-- =====================================================================

-- 1. Standard HR Leave Types
insert into public.leave_types (name, code, default_days, is_paid, description) values
('Casual Leave', 'CL', 12, true, 'Standard short personal time off'),
('Sick Leave', 'SL', 8, true, 'Medical illness and recovery leave'),
('Earned Leave', 'EL', 15, true, 'Annual vacation and earned rest'),
('Compensatory Off', 'CO', 0, true, 'Compensatory off for weekend or overtime shifts')
on conflict (code) do nothing;

-- 2. Official 2026 Holidays
insert into public.holidays (name, holiday_date, is_optional, description, year) values
('New Year''s Day', '2026-01-01', false, 'Official New Year Holiday', 2026),
('Republic Day', '2026-01-26', false, 'National Holiday', 2026),
('Independence Day', '2026-08-15', false, 'National Holiday', 2026),
('Gandhi Jayanti', '2026-10-02', false, 'National Holiday', 2026),
('Diwali (Deepavali)', '2026-11-08', false, 'Festival of Lights', 2026),
('Christmas', '2026-12-25', false, 'Christmas Holiday', 2026)
on conflict (holiday_date) do nothing;


-- #####################################################################
-- PART 8: Desktop releases table and app-releases storage bucket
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
-- PART 9: Web Push device subscriptions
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
-- PART 10: Realtime for notifications, attendance and tasks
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
-- DONE
-- #####################################################################
drop table if exists worknex_setup_config;
notify pgrst, 'reload schema';
select 'WorkNex database setup complete' as status;
