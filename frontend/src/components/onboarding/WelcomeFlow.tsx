/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Compass,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageSquareShare,
  ShieldCheck,
  Users2,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/authStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getDesktopNotificationPermission, requestDesktopNotificationPermission } from '@/lib/desktopNotification';
import { subscribeToPush, isWebPushSupported } from '@/lib/webPush';
import { cn } from '@/lib/utils';
import appIcon from '@/assets/app-icon.png';

type StepId = 'welcome' | 'password' | 'notifications' | 'ready';

const ROLE_COPY: Record<string, { label: string; perks: { icon: React.ElementType; text: string }[] }> = {
  employee: {
    label: 'Team member',
    perks: [
      { icon: Clock, text: 'Punch in and out, take breaks and see your weekly hours' },
      { icon: CheckSquare, text: 'Track your tasks on a simple Kanban board' },
      { icon: MessageSquareShare, text: 'Post a 30-second daily standup' },
      { icon: CalendarDays, text: 'Apply for leave and see company holidays' },
    ],
  },
  manager: {
    label: 'Manager',
    perks: [
      { icon: Users2, text: 'See who is in, on break or on leave right now' },
      { icon: CheckSquare, text: 'Assign tasks and follow progress across projects' },
      { icon: MessageSquareShare, text: "Read your team's standups in one place" },
      { icon: CalendarDays, text: 'Approve leave requests in a click' },
    ],
  },
  admin: {
    label: 'Admin',
    perks: [
      { icon: Users2, text: 'Onboard employees and manage roles and departments' },
      { icon: Clock, text: 'Set attendance policy, shifts and working Saturdays' },
      { icon: Video, text: 'Schedule meetings and company-wide syncs' },
      { icon: CalendarDays, text: 'Manage leave types and holidays' },
    ],
  },
};
ROLE_COPY.super_admin = { ...ROLE_COPY.admin, label: 'Super Admin' };

function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const capped = Math.min(4, score);
  return { score: capped, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][capped] };
}

/**
 * First-run experience. Shown once per user per device after the first
 * sign-in: welcome -> choose your own password -> enable notifications ->
 * offer the guided tour.
 */
export function WelcomeFlow() {
  const { currentUser, activeRole, isAuthenticated } = useAuthStore();
  const { welcomeOpen, setWelcomeOpen, update, startTour, get } = useOnboardingStore();

  const needsPassword = React.useRef(false);
  const [steps, setSteps] = React.useState<StepId[]>(['welcome', 'notifications', 'ready']);
  const [stepIndex, setStepIndex] = React.useState(0);

  // Open automatically on first sign-in.
  React.useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    if (get(currentUser.id).welcomeDone) return;
    let cancelled = false;
    (async () => {
      // Ask accounts created by an admin to replace their temporary password.
      if (supabase && isSupabaseConfigured) {
        const { data } = await supabase.auth.getUser();
        needsPassword.current = Boolean(data.user && !data.user.user_metadata?.password_changed);
      }
      if (cancelled) return;
      setSteps(needsPassword.current ? ['welcome', 'password', 'notifications', 'ready'] : ['welcome', 'notifications', 'ready']);
      setStepIndex(0);
      setWelcomeOpen(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, currentUser?.id]);

  if (!welcomeOpen || !isAuthenticated) return null;

  const step = steps[stepIndex];
  const firstName = (currentUser.full_name || '').split(' ')[0] || 'there';
  const roleCopy = ROLE_COPY[activeRole] || ROLE_COPY.employee;

  const next = () => setStepIndex((i) => Math.min(steps.length - 1, i + 1));
  const close = (withTour: boolean) => {
    update(currentUser.id, { welcomeDone: true, lastSeenVersion: __APP_VERSION__ });
    setWelcomeOpen(false);
    if (withTour) setTimeout(() => startTour(), 150);
    else update(currentUser.id, { tourDone: true });
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgb(3_5_12/0.78)] p-4 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-[560px] overflow-hidden rounded-3xl border border-line-strong bg-surface shadow-pop animate-scale-in">
        <div className="wnx-mesh pointer-events-none absolute inset-0 opacity-80" />

        {/* Progress */}
        <div className="relative flex gap-1.5 px-7 pt-6">
          {steps.map((s, i) => (
            <span key={s} className={cn('h-1 flex-1 rounded-full transition-colors', i <= stepIndex ? 'bg-blue-400' : 'bg-line-strong')} />
          ))}
        </div>

        <div key={step} className="relative px-7 pb-7 pt-6 animate-rise-in">
          {step === 'welcome' && (
            <>
              <img src={appIcon} alt="" className="h-14 w-14 rounded-2xl shadow-glow" />
              <h2 className="mt-5 text-2xl font-extrabold text-white">
                Welcome to WorkNex, <span className="wnx-gradient-text">{firstName}</span>
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                You are signed in as <span className="font-semibold text-white">{roleCopy.label}</span>. Here is what you can do:
              </p>
              <ul className="mt-5 space-y-2.5">
                {roleCopy.perks.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3 rounded-xl border border-line-strong/70 bg-elevated/60 px-3.5 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[13px] text-slate-200">{text}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex items-center justify-between">
                <span className="text-xs text-slate-500">Takes about a minute</span>
                <PrimaryButton onClick={next}>
                  Let's get you set up <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              </div>
            </>
          )}

          {step === 'password' && <PasswordStep onDone={next} />}

          {step === 'notifications' && <NotificationsStep employeeId={currentUser.id} onDone={next} />}

          {step === 'ready' && (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
                <Check className="h-7 w-7" />
              </div>
              <h2 className="mt-5 text-2xl font-extrabold text-white">You're all set</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Want a quick look around? The tour points out the five things you will use every day. You can replay it any time from
                the <span className="font-semibold text-white">Help</span> menu.
              </p>
              <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                <button
                  onClick={() => close(false)}
                  className="h-10 rounded-xl px-4 text-sm font-medium text-slate-300 hover:bg-elevated hover:text-white"
                >
                  I'll explore on my own
                </button>
                <PrimaryButton onClick={() => close(true)}>
                  <Compass className="h-4 w-4" /> Take the 1-minute tour
                </PrimaryButton>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function PrimaryButton({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-glow transition hover:bg-blue-500 disabled:opacity-50',
        className
      )}
    >
      {children}
    </button>
  );
}

function PasswordStep({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [show, setShow] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const strength = passwordStrength(pw);
  const valid = pw.length >= 8 && pw === confirm;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !supabase) return;
    setSaving(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pw, data: { password_changed: true } });
    setSaving(false);
    if (err) {
      setError(err.message.includes('different') ? 'Choose a password different from your temporary one.' : err.message);
      return;
    }
    toast.success('Your new password is saved');
    onDone();
  };

  const skip = async () => {
    // Remember the choice so we do not ask again on every device.
    await supabase?.auth.updateUser({ data: { password_changed: true } }).catch(() => {});
    onDone();
  };

  return (
    <form onSubmit={save}>
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-300">
        <KeyRound className="h-7 w-7" />
      </div>
      <h2 className="mt-5 text-2xl font-extrabold text-white">Choose your own password</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        Your administrator gave you a temporary password. Replace it with one only you know.
      </p>

      <div className="mt-5 space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-slate-300">New password</span>
          <div className="relative">
            <input
              type={show ? 'text' : 'password'}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="new-password"
              autoFocus
              className="h-11 w-full rounded-xl border border-line-strong bg-app px-3.5 pr-10 text-sm text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
              placeholder="At least 8 characters"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-white"
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {pw && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1 flex-1 rounded-full',
                      i < strength.score
                        ? strength.score <= 1
                          ? 'bg-rose-500'
                          : strength.score === 2
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                        : 'bg-line-strong'
                    )}
                  />
                ))}
              </div>
              <span className="w-16 text-right text-[11px] text-slate-400">{strength.label}</span>
            </div>
          )}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-slate-300">Confirm password</span>
          <input
            type={show ? 'text' : 'password'}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className="h-11 w-full rounded-xl border border-line-strong bg-app px-3.5 text-sm text-white outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
          />
          {confirm && confirm !== pw && <span className="mt-1.5 block text-[11px] text-rose-400">Passwords do not match</span>}
        </label>
        {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <button type="button" onClick={skip} className="text-xs font-medium text-slate-400 hover:text-slate-200">
          Keep my current password
        </button>
        <PrimaryButton type="submit" disabled={!valid || saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Save password
        </PrimaryButton>
      </div>
    </form>
  );
}

function NotificationsStep({ employeeId, onDone }: { employeeId: string; onDone: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const already = getDesktopNotificationPermission() === 'granted';

  const enable = async () => {
    setBusy(true);
    const res = await requestDesktopNotificationPermission();
    if (res === 'granted') {
      if (isWebPushSupported() && isSupabaseConfigured) await subscribeToPush(employeeId).catch(() => {});
      toast.success('Notifications are on');
    } else if (res === 'denied') {
      toast.error('Notifications are blocked. You can allow them later in your system settings.');
    }
    setBusy(false);
    onDone();
  };

  return (
    <>
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
        <BellRing className="h-7 w-7" />
      </div>
      <h2 className="mt-5 text-2xl font-extrabold text-white">Never miss what matters</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
        Get a desktop alert when you are assigned a task, invited to a meeting, or your leave is approved. We only notify you about your
        own work.
      </p>
      <div className="mt-5 rounded-xl border border-line-strong/70 bg-elevated/60 p-4">
        <div className="flex items-start gap-3">
          <Bell className="mt-0.5 h-4 w-4 text-blue-300" />
          <div>
            <p className="text-[13px] font-semibold text-white">Task assigned: Prepare Q1 report</p>
            <p className="text-xs text-slate-400">Priya assigned you a task due Friday</p>
          </div>
        </div>
      </div>
      <div className="mt-7 flex items-center justify-between">
        <button onClick={onDone} className="text-xs font-medium text-slate-400 hover:text-slate-200">
          Not now
        </button>
        {already ? (
          <PrimaryButton onClick={onDone}>
            <Check className="h-4 w-4" /> Already enabled, continue
          </PrimaryButton>
        ) : (
          <PrimaryButton onClick={enable} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Turn on notifications
          </PrimaryButton>
        )}
      </div>
    </>
  );
}
