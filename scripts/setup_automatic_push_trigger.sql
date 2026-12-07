-- WorkNex — Copyright (c) 2026 Anurag Handique. All rights reserved.
-- Proprietary and confidential. Unauthorized copying, rebranding or
-- redistribution is strictly prohibited. See LICENSE.
-- ==============================================================================
-- WORKNEX: AUTOMATED DATABASE TRIGGER FOR SERVER-SIDE PUSH NOTIFICATIONS
-- ==============================================================================
-- Calls the `send-push` Edge Function whenever a row is inserted into
-- public.notifications, so Windows / macOS alerts arrive even when the app
-- is closed.
--
-- BEFORE RUNNING, replace the two placeholders below:
--   YOUR_PROJECT_REF         -> the id in your Supabase URL (https://<ref>.supabase.co)
--   YOUR_PUSH_WEBHOOK_SECRET -> the same value you set as the PUSH_WEBHOOK_SECRET
--                               secret on the send-push Edge Function
-- Run setup_web_push_notifications.sql first.
-- ==============================================================================

-- 1. pg_net lets Postgres make asynchronous HTTP requests (functions live in schema "net")
create extension if not exists pg_net;

-- 2. Function that posts the new notification to the Edge Function
create or replace function public.trigger_send_push_notification()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-push',
    body := jsonb_build_object(
      'employee_id', new.employee_id,
      'title', new.title,
      'body', new.message,
      'url', coalesce(new.action_url, '/'),
      'tag', coalesce(new.id::text, 'worknex-notif')
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', 'YOUR_PUSH_WEBHOOK_SECRET'
    )
  );
  return new;
exception when others then
  -- Never block the notification insert if push dispatch fails
  raise warning 'send-push dispatch failed: %', sqlerrm;
  return new;
end;
$$;

-- Only the trigger should run this function
revoke all on function public.trigger_send_push_notification() from public, anon, authenticated;

-- 3. Attach the trigger to the notifications table
drop trigger if exists on_notification_created_push on public.notifications;
create trigger on_notification_created_push
  after insert on public.notifications
  for each row
  execute function public.trigger_send_push_notification();

-- Verification
select 'Automated push trigger installed on public.notifications' as status;
