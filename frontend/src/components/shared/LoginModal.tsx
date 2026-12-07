/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Clock,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Users2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useDataStore } from '@/stores/dataStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import wordmark from '@/assets/worknex-wordmark-dark.png';
import appIcon from '@/assets/app-icon.png';

const FEATURES = [
  { icon: Clock, title: 'Attendance that runs itself', body: 'Punch in, take breaks and see your week at a glance.' },
  { icon: CheckSquare, title: 'Tasks and projects together', body: 'Kanban boards, standups and meetings in one place.' },
  { icon: CalendarDays, title: 'Leave without the paperwork', body: 'Apply, approve and plan around holidays in seconds.' },
  { icon: Users2, title: 'Built for every role', body: 'Employees, managers and admins each get what they need.' },
];

export function LoginModal() {
  const navigate = useNavigate();
  const { isAuthenticated, login, isLoadingAuth } = useAuthStore();
  const { fetchSupabaseData } = useDataStore();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [capsLock, setCapsLock] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [helpOpen, setHelpOpen] = React.useState<'first' | 'forgot' | null>(null);

  if (isAuthenticated) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    const cleanPassword = password.trim();
    if (!cleanEmail || !cleanPassword) {
      setError('Enter your work email and password to continue.');
      return;
    }
    setSubmitting(true);
    const result = await login(cleanEmail, cleanPassword);
    setSubmitting(false);
    if (result.success) {
      toast.success('Signed in. Welcome to WorkNex!');
      fetchSupabaseData();
    } else {
      setError(result.error || 'That email and password do not match. Please try again.');
    }
  };

  const onPasswordKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);
  const busy = submitting || isLoadingAuth;

  return (
    <div className="fixed inset-0 z-50 flex select-none overflow-hidden bg-app animate-fade-in">
      {/* Brand panel */}
      <aside className="relative hidden w-[52%] flex-col justify-between overflow-hidden border-r border-line p-12 lg:flex">
        <div className="wnx-mesh absolute inset-0" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at 30% 30%, black 20%, transparent 70%)',
          }}
        />

        <img src={wordmark} alt="WorkNex" className="relative w-56 object-contain" draggable={false} />

        <div className="relative max-w-lg animate-rise-in">
          <h1 className="text-[42px] font-extrabold leading-[1.08] text-white">
            Your whole workday,
            <br />
            <span className="wnx-gradient-text">in one place.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
            WorkNex brings attendance, tasks, standups, meetings and leave together, so your team spends less time on admin and more
            time on work.
          </p>

          <div className="mt-9 grid grid-cols-2 gap-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 backdrop-blur-sm">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <h3 className="mt-3 text-[13.5px] font-semibold text-white">{title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-xs text-slate-500">
          <span>
            © 2026 WorkNex · Designed &amp; developed by <span className="font-semibold text-slate-300">Anurag Handique</span>
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-medium text-slate-400">
            v{__APP_VERSION__}
          </span>
        </div>
      </aside>

      {/* Sign-in panel */}
      <main className="relative flex flex-1 items-center justify-center overflow-y-auto p-6 sm:p-10">
        <div className="wnx-mesh absolute inset-0 opacity-40 lg:hidden" />
        <div className="relative w-full max-w-[400px] animate-rise-in">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src={appIcon} alt="" className="h-10 w-10 rounded-xl" />
            <span className="font-display text-xl font-extrabold text-white">
              Work<span className="wnx-gradient-text">Nex</span>
            </span>
          </div>

          <h2 className="text-[28px] font-extrabold text-white">Sign in</h2>
          <p className="mt-1.5 text-sm text-slate-400">Welcome back. Use the work email your administrator registered for you.</p>

          {!isSupabaseConfigured && (
            <div className="mt-5 flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12.5px] text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              This copy of WorkNex is not connected to a workspace yet. Contact your administrator.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-[12.5px] leading-relaxed text-rose-200 animate-fade-in"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <span>{error.replace(/^[A-Za-z ]+: /, '')}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-300">Work email</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="you@company.com"
                  autoFocus
                  required
                  autoComplete="username"
                  className="h-12 w-full select-text rounded-xl border border-line-strong bg-surface pl-10 pr-3.5 text-[14px] text-white placeholder:text-slate-500 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 flex items-center justify-between text-[13px] font-medium text-slate-300">
                Password
                <button
                  type="button"
                  onClick={() => setHelpOpen(helpOpen === 'forgot' ? null : 'forgot')}
                  className="text-[12.5px] font-medium text-blue-300 hover:text-blue-200"
                >
                  Forgot password?
                </button>
              </span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={onPasswordKey}
                  onKeyUp={onPasswordKey}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                  className="h-12 w-full select-text rounded-xl border border-line-strong bg-surface pl-10 pr-11 text-[14px] text-white placeholder:text-slate-500 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition hover:bg-elevated hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {capsLock && (
                <span className="mt-1.5 flex items-center gap-1.5 text-[12px] text-amber-300">
                  <AlertCircle className="h-3.5 w-3.5" /> Caps Lock is on
                </span>
              )}
            </label>

            {helpOpen === 'forgot' && (
              <div className="rounded-xl border border-line-strong bg-surface p-4 text-[12.5px] leading-relaxed text-slate-300 animate-fade-in">
                <div className="mb-1 flex items-center gap-2 font-semibold text-white">
                  <KeyRound className="h-4 w-4 text-blue-300" /> Reset your password
                </div>
                Passwords are managed by your organisation. Ask your WorkNex administrator to set a new temporary password for you. You will
                choose your own password the next time you sign in.
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[14px] font-semibold text-white shadow-glow transition hover:bg-blue-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Signing in…
                </>
              ) : (
                <>
                  Sign in <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* First-time help */}
          <div className="mt-6 overflow-hidden rounded-xl border border-line-strong/80 bg-surface/70">
            <button
              type="button"
              onClick={() => setHelpOpen(helpOpen === 'first' ? null : 'first')}
              className="flex w-full items-center justify-between px-4 py-3 text-left"
              aria-expanded={helpOpen === 'first'}
            >
              <span className="flex items-center gap-2.5 text-[13px] font-semibold text-white">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                First time signing in?
              </span>
              <ChevronDown className={cn('h-4 w-4 text-slate-400 transition-transform', helpOpen === 'first' && 'rotate-180')} />
            </button>
            {helpOpen === 'first' && (
              <ol className="space-y-3 border-t border-line-strong/70 px-4 py-4 animate-fade-in">
                {[
                  ['Use your work email', 'The address your administrator added you with.'],
                  ['Enter your temporary password', 'Your administrator shares it with you when your account is created.'],
                  ['Choose your own password', 'We will ask you to set a private password, then show you around.'],
                ].map(([t, b], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-[12px] font-bold text-blue-300">
                      {i + 1}
                    </span>
                    <span>
                      <span className="block text-[13px] font-medium text-white">{t}</span>
                      <span className="block text-[12px] text-slate-400">{b}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="mt-8 flex items-center justify-between text-[12.5px] text-slate-500">
            <button
              type="button"
              onClick={() => navigate('/download')}
              className="inline-flex items-center gap-1.5 transition hover:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" /> Get the desktop app
            </button>
            <span className="lg:hidden">v{__APP_VERSION__}</span>
            <span className="hidden items-center gap-1.5 lg:inline-flex">
              <Lock className="h-3.5 w-3.5" /> Secure sign-in
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
