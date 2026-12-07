-- WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
-- Proprietary and confidential. Unauthorized copying, rebranding or
-- redistribution is strictly prohibited. See LICENSE.
-- =====================================================================
-- WORKNEX — SECURITY PATCH: block privilege escalation
-- =====================================================================
-- GENERATED FILE: rebuild with node scripts/tools/build-complete-setup.mjs
-- SUPERSEDED: databases set up or upgraded with multitenant_setup.sql already
-- include these fixes. Do NOT run this on a multi-tenant database: it would
-- replace the organisation-aware onboarding function.
-- Run once in Supabase → SQL Editor → New query. Safe to re-run.
-- Fixes:
--   1. create_employee_account: admins only; Super Admin only for
--      super_admin; signed-out visitors can no longer call it.
--   2. Profiles: non-admins cannot change roles, account status or login
--      link; only a Super Admin can grant or remove super_admin.
--   3. Roles are read from profiles only, never from user-editable
--      account metadata (role helpers and every RLS policy).
-- =====================================================================

-- 1. Role helpers ------------------------------------------------------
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

-- 2. Onboarding RPC and profile role guard -----------------------------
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

-- 3. Remove user_metadata role checks from existing RLS policies --------
do $patch$
declare
  r record;
  v_pat text := '\(\(auth\.jwt\(\) -> ''user_metadata''::text\) ->> ''role''::text\) = ANY \(ARRAY\[[^]]*\]\)';
  v_qual text;
  v_check text;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') like '%user_metadata%' or coalesce(with_check, '') like '%user_metadata%')
  loop
    v_qual := regexp_replace(r.qual, v_pat, 'false', 'g');
    v_check := regexp_replace(r.with_check, v_pat, 'false', 'g');
    if coalesce(v_qual, '') like '%user_metadata%' or coalesce(v_check, '') like '%user_metadata%' then
      raise warning 'Policy %.% still references user_metadata; review it by hand', r.tablename, r.policyname;
      continue;
    end if;
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if v_qual is not null then v_sql := v_sql || ' using (' || v_qual || ')'; end if;
    if v_check is not null then v_sql := v_sql || ' with check (' || v_check || ')'; end if;
    execute v_sql;
  end loop;
end
$patch$;

notify pgrst, 'reload schema';

select
  pg_get_functiondef('public.create_employee_account(text,text,text,text,text,text,text,text)'::regprocedure) like '%Only admins can create%' as rpc_guarded,
  has_function_privilege('anon', 'public.create_employee_account(text,text,text,text,text,text,text,text)', 'execute') as anon_can_call,
  exists (select 1 from pg_trigger where tgname = 'guard_profile_privileges') as role_guard_trigger,
  (select count(*) from pg_policies where coalesce(qual, '') || coalesce(with_check, '') like '%user_metadata%') as metadata_policies_left;
