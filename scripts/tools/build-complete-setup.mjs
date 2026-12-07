/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

// Builds scripts/worknex_complete_setup.sql: one paste-and-run script that
// creates the whole WorkNex database on an empty Supabase project.
// Run: node scripts/tools/build-complete-setup.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) =>
  fs.readFileSync(path.join(dir, f), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/^-- WorkNex — Copyright[^\n]*\n(--[^\n]*\n){2}/, '');

const parts = [
  ['complete_rbac_rls_setup.sql', 'Core schema: tables, role helpers, Row-Level Security and onboarding RPC'],
  ['add_meeting_decline_reason.sql', 'Meetings: decline reason column'],
  ['fix_attendance_and_notifications_schema.sql', 'Attendance breaks and extra notification types'],
  ['add_location_columns.sql', 'Attendance punch location columns'],
  ['add_standup_columns.sql', 'Standup meeting link, timing and cutoff settings'],
  ['setup_app_releases.sql', 'Desktop releases table and app-releases storage bucket'],
  ['setup_web_push_notifications.sql', 'Web Push device subscriptions'],
  ['enable_realtime_replication.sql', 'Realtime for notifications, attendance and tasks'],
  ['multitenant_setup.sql', 'Multi-tenant organisations, per-organisation security and self-service sign-up'],
];

let core = read(parts[0][0]);
// Global seed data (departments, designations, leave types and a fixed Super
// Admin) is replaced by per-organisation defaults and the platform owner
// bootstrap at the end of the script.
const seedStart = core.indexOf('-- STEP 8: SEED');
const seedEnd = core.indexOf('-- STEP 9:');
if (seedStart < 0 || seedEnd < 0) throw new Error('core seed step not found');
core = core.slice(0, core.lastIndexOf('-- ----', seedStart)) + core.slice(core.lastIndexOf('-- ----', seedEnd));
if (/admin@worknex.app|WorkNex@2026/.test(core)) throw new Error('hardcoded admin values left in core');

const banner = (n, file, title) =>
  `\n\n-- #####################################################################\n-- PART ${n}: ${title}\n-- (from scripts/${file})\n-- #####################################################################\n\n`;

let out = `-- WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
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
`;
parts.forEach(([file, title], i) => {
  out += banner(i + 1, file, title) + (i === 0 ? core : read(file)).trim() + '\n';
});
out += `\n\n-- #####################################################################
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
`;
fs.writeFileSync(path.join(dir, 'worknex_complete_setup.sql'), out);
console.log('wrote scripts/worknex_complete_setup.sql', out.split('\n').length, 'lines');

// ---------------------------------------------------------------------
// Security patch for databases set up before the role-escalation fixes.
// Small and self-contained: no config block, no seed data.
// ---------------------------------------------------------------------
const coreSrc = read(parts[0][0]);
const cut = (from, to) => {
  const a = coreSrc.indexOf(from);
  const b = coreSrc.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('patch: section not found: ' + from);
  return coreSrc.slice(a, b);
};
const helpers = cut('create or replace function public.get_auth_role()', 'grant execute on function public.current_profile_id');
const rpc = cut('create or replace function public.create_employee_account(', '-- @security:role-guard-end') + '-- @security:role-guard-end\n';
const patch = `-- WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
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
${helpers.trim()}

-- 2. Onboarding RPC and profile role guard -----------------------------
drop function if exists public.create_employee_account(text, text, text, text, text, text, text);

${rpc.trim()}

-- 3. Remove user_metadata role checks from existing RLS policies --------
do $patch$
declare
  r record;
  v_pat text := '\\(\\(auth\\.jwt\\(\\) -> ''user_metadata''::text\\) ->> ''role''::text\\) = ANY \\(ARRAY\\[[^]]*\\]\\)';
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
`;
fs.writeFileSync(path.join(dir, 'security_patch_role_escalation.sql'), patch);
console.log('wrote scripts/security_patch_role_escalation.sql', patch.split('\n').length, 'lines');
