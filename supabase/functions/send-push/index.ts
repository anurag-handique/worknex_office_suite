/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

// ==============================================================================
// SUPABASE EDGE FUNCTION: send-push
// ==============================================================================
// Sends encrypted Web Push notifications (VAPID) to every device an employee
// has registered in `push_subscriptions`. Called by the database trigger in
// scripts/setup_automatic_push_trigger.sql whenever a notification row is
// inserted.
//
// Required secrets (Dashboard → Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY      public key (same value as VITE_VAPID_PUBLIC_KEY in the app)
//   VAPID_PRIVATE_KEY     private key (never put this in the app)
//   VAPID_SUBJECT         mailto: address, e.g. mailto:you@example.com
//   PUSH_WEBHOOK_SECRET   shared secret; the trigger sends it in x-webhook-secret
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
//
// Deploy with "Verify JWT" turned OFF: the webhook secret protects the function.
// ==============================================================================

import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@worknex.app';
const PUSH_WEBHOOK_SECRET = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '';

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  // Only the database trigger (which knows the shared secret) may send pushes.
  if (!PUSH_WEBHOOK_SECRET || req.headers.get('x-webhook-secret') !== PUSH_WEBHOOK_SECRET) {
    return json({ error: 'Unauthorized' }, 401);
  }
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return json({ error: 'VAPID keys are not configured on this function' }, 500);
  }

  try {
    const { employee_id, title, body, url, tag, data } = await req.json();

    if (!employee_id || !title) {
      return json({ error: 'Missing required parameters: employee_id, title' }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // 1. Every registered desktop / browser subscription for this employee
    const { data: subscriptions, error: fetchError } = await supabase
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth')
      .eq('employee_id', employee_id);

    if (fetchError) throw fetchError;

    if (!subscriptions || subscriptions.length === 0) {
      return json({ success: true, message: 'No registered push subscriptions for this employee.', dispatchedCount: 0 });
    }

    // 2. Payload read by the service worker (public/sw.js)
    const payload = JSON.stringify({
      title,
      body: body || 'You have an update in your workspace.',
      url: url || '/',
      tag: tag || `worknex-${Date.now()}`,
      data: data || {},
    });

    const expiredEndpoints: string[] = [];
    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          return await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
          );
        } catch (err: any) {
          // 404 / 410: the browser dropped this subscription, so remove it
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            expiredEndpoints.push(sub.endpoint);
          }
          throw err;
        }
      }),
    );

    // 3. Clean up expired subscriptions
    if (expiredEndpoints.length > 0) {
      await supabase.from('push_subscriptions').delete().in('endpoint', expiredEndpoints);
    }

    const failures = results
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => r.reason?.body || r.reason?.message || String(r.reason));

    return json({
      success: true,
      dispatchedCount: results.length - failures.length,
      totalEndpoints: subscriptions.length,
      cleanedUpExpiredCount: expiredEndpoints.length,
      failures,
    });
  } catch (err: any) {
    return json({ error: err?.message || 'Internal Server Error' }, 500);
  }
});
