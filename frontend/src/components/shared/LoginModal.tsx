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
  Building2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  UserRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useDataStore } from '@/stores/dataStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { toast } from 'sonner';
import wordmark from '@/assets/worknex-wordmark-dark.png';
import appIcon from '@/assets/app-icon.png';

// three.js is only downloaded when the sign-in screen is actually shown on a wide screen.
const LoginScene = React.lazy(() => import('./LoginScene'));

/**
 * Orbit geometry, in percent of the sign-in screen. The brand panel is 52% wide
 * and its right edge follows an orbit: an ellipse centred on the screen's left edge.
 */
const PANEL_W = 52;
const ORBIT_RY = 78;

/** Glowing gradient line drawn along the brand panel's curved edge. */
function OrbitDivider() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="wnx-orbit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="30%" stopColor="#818cf8" />
            <stop offset="55%" stopColor="#a855f7" />
            <stop offset="80%" stopColor="#ec4899" />
            <stop offset="100%" stopColor="#ec4899" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Soft glow under the main orbit */}
        <ellipse
          cx="0" cy="50" rx={PANEL_W} ry={ORBIT_RY}
          fill="none" stroke="url(#wnx-orbit)" strokeWidth="10" strokeOpacity="0.18"
          vectorEffect="non-scaling-stroke" style={{ filter: 'blur(6px)' }}
        />
        <ellipse
          cx="0" cy="50" rx={PANEL_W} ry={ORBIT_RY}
          fill="none" stroke="url(#wnx-orbit)" strokeWidth="1.5" vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

function useIsWide() {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = React.useState(() => window.matchMedia(query).matches);
  React.useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
}

const INPUT_CLASS =
  'h-12 w-full select-text rounded-xl border border-line-strong bg-surface pl-10 pr-3.5 text-[14px] text-white placeholder:text-slate-500 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15';

type Mode = 'signin' | 'signup' | 'check-inbox';

export function LoginModal() {
  const navigate = useNavigate();
  const { isAuthenticated, login, signUpOrganization, isLoadingAuth, authError } = useAuthStore();
  const { fetchSupabaseData } = useDataStore();

  const [mode, setMode] = React.useState<Mode>('signin');
  const [orgName, setOrgName] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [capsLock, setCapsLock] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [helpOpen, setHelpOpen] = React.useState<'forgot' | null>(null);
  const wide = useIsWide();

  // Show a reason when a background session check signed the user out.
  React.useEffect(() => {
    if (authError && !isAuthenticated) setError(authError);
  }, [authError, isAuthenticated]);

  if (isAuthenticated) return null;

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setHelpOpen(null);
    setPassword('');
  };

  const handleSignIn = async (e: React.FormEvent) => {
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
      const org = useAuthStore.getState().organization;
      toast.success(org ? `Signed in to ${org.name}.` : 'Signed in. Welcome to WorkNex!');
      fetchSupabaseData();
    } else {
      setError(result.error || 'That email and password do not match. Please try again.');
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await signUpOrganization({ orgName, fullName, email, password });
    setSubmitting(false);
    if (!result.success) {
      setError(result.error || 'Could not create your organisation. Please try again.');
      return;
    }
    if (result.needsConfirmation) {
      setPassword('');
      setMode('check-inbox');
      return;
    }
    toast.success(`${orgName.trim()} is ready. Welcome to WorkNex!`);
    fetchSupabaseData();
  };

  const onPasswordKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);
  const busy = submitting || (mode === 'signin' && isLoadingAuth);
  const canSignUp = isSupabaseConfigured;

  const errorBox = error && (
    <div
      role="alert"
      className="mt-5 flex gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-[12.5px] leading-relaxed text-rose-200 animate-fade-in"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
      <span>{error.replace(/^[A-Za-z ]+: /, '')}</span>
    </div>
  );

  const passwordField = (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-[13px] font-medium text-slate-300">
        Password
        {mode === 'signin' && (
          <button
            type="button"
            onClick={() => setHelpOpen(helpOpen === 'forgot' ? null : 'forgot')}
            className="text-[12.5px] font-medium text-blue-300 hover:text-blue-200"
          >
            Forgot password?
          </button>
        )}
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
          placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
          required
          minLength={mode === 'signup' ? 8 : undefined}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          className={`${INPUT_CLASS} pr-11`}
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
  );

  const emailField = (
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
          autoFocus={mode === 'signin'}
          required
          autoComplete={mode === 'signup' ? 'email' : 'username'}
          className={INPUT_CLASS}
        />
      </div>
    </label>
  );

  const submitButton = (idle: string, working: string) => (
    <button
      type="submit"
      disabled={busy}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[14px] font-semibold text-white shadow-glow transition hover:bg-blue-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" /> {working}
        </>
      ) : (
        <>
          {idle} <ArrowRight className="h-4 w-4" />
        </>
      )}
    </button>
  );

  return (
    <div data-accent="indigo" className="fixed inset-0 z-50 flex select-none overflow-hidden bg-app animate-fade-in">
      {wide && <OrbitDivider />}

      {/* Brand panel */}
      <aside
        className="relative isolate hidden w-[52%] flex-col justify-between overflow-hidden bg-surface p-12 lg:flex"
        // Right edge follows an orbit: an ellipse centred on the panel's left edge.
        style={{ clipPath: `ellipse(100% ${ORBIT_RY}% at 0% 50%)` }}
      >
        <div className="wnx-mesh absolute inset-0" />
        {wide && (
          <React.Suspense fallback={null}>
            <LoginScene />
          </React.Suspense>
        )}
        {/* Keeps the headline readable over the 3D scene */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-app/50 via-transparent to-transparent" />

        <img src={wordmark} alt="WorkNex" className="relative w-56 object-contain" draggable={false} />

        <div className="relative max-w-lg animate-rise-in">
          <h1 className="text-[42px] font-extrabold leading-[1.08] text-white">
            Your whole workday,
            <br />
            <span className="wnx-gradient-text">in one place.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
            Attendance, tasks, meetings and leave for your whole team.
          </p>
        </div>

        <div className="relative flex items-center gap-3 text-xs text-slate-500">
          <span>
            © 2026 WorkNex · Designed &amp; developed by <a
              href="https://anuraghandique.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-300 underline-offset-4 transition hover:text-white hover:underline"
            >
              Anurag Handique
            </a>
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-medium text-slate-400">
            v{__APP_VERSION__}
          </span>
        </div>
      </aside>

      {/* Sign-in panel */}
      <main className="relative z-20 flex flex-1 items-center justify-center overflow-y-auto p-6 sm:p-10">
        <div className="wnx-mesh absolute inset-0 opacity-40 lg:hidden" />
        <div className="relative w-full max-w-[400px] animate-rise-in">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src={appIcon} alt="" className="h-10 w-10 rounded-xl" />
            <span className="font-display text-xl font-extrabold text-white">
              Work<span className="wnx-gradient-text">Nex</span>
            </span>
          </div>

          {mode === 'check-inbox' ? (
            <div className="animate-fade-in">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-300">
                <MailCheck className="h-6 w-6" />
              </div>
              <h2 className="text-[28px] font-extrabold text-white">Check your inbox</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                We sent a confirmation link to <span className="font-semibold text-slate-200">{email.trim().toLowerCase()}</span>.
                Open it, then come back and sign in. Your organisation{' '}
                <span className="font-semibold text-slate-200">{orgName.trim()}</span> is set up the first time you sign in.
              </p>
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="mt-7 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-[14px] font-semibold text-white shadow-glow transition hover:bg-blue-500"
              >
                Go to sign in <ArrowRight className="h-4 w-4" />
              </button>
              <p className="mt-4 text-center text-[12.5px] text-slate-500">
                No email after a few minutes? Check your spam folder.
              </p>
            </div>
          ) : mode === 'signup' ? (
            <>
              <h2 className="text-[28px] font-extrabold text-white">Create your organisation</h2>
              <p className="mt-1.5 text-sm text-slate-400">Free to start. You become its administrator and can add your team.</p>

              {errorBox}

              <form onSubmit={handleSignUp} className="mt-6 space-y-4" noValidate>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-300">Organisation name</span>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      value={orgName}
                      onChange={(e) => {
                        setOrgName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Acme Inc."
                      autoFocus
                      required
                      maxLength={80}
                      autoComplete="organization"
                      className={INPUT_CLASS}
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-300">Your name</span>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Jane Doe"
                      required
                      maxLength={80}
                      autoComplete="name"
                      className={INPUT_CLASS}
                    />
                  </div>
                </label>
                {emailField}
                {passwordField}
                {submitButton('Create organisation', 'Creating…')}
              </form>

              <p className="mt-6 text-center text-[13px] text-slate-400">
                Already have an account?{' '}
                <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-blue-300 hover:text-blue-200">
                  Sign in
                </button>
              </p>
            </>
          ) : (
            <>
              <h2 className="text-[28px] font-extrabold text-white">Sign in</h2>
              <p className="mt-1.5 text-sm text-slate-400">Welcome back. WorkNex finds your organisation from your email.</p>

              {!isSupabaseConfigured && (
                <div className="mt-5 flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12.5px] text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  This copy of WorkNex is not connected to a workspace yet. Contact your administrator.
                </div>
              )}

              {errorBox}

              <form onSubmit={handleSignIn} className="mt-6 space-y-4" noValidate>
                {emailField}
                {passwordField}

                {helpOpen === 'forgot' && (
                  <div className="rounded-xl border border-line-strong bg-surface p-4 text-[12.5px] leading-relaxed text-slate-300 animate-fade-in">
                    <div className="mb-1 flex items-center gap-2 font-semibold text-white">
                      <KeyRound className="h-4 w-4 text-blue-300" /> Reset your password
                    </div>
                    Ask your organisation's WorkNex administrator to set a new temporary password for you. You will choose your own
                    password the next time you sign in.
                  </div>
                )}

                {submitButton('Sign in', 'Signing in…')}
              </form>

              {canSignUp && (
                <p className="mt-6 text-center text-[13px] text-slate-400">
                  New to WorkNex?{' '}
                  <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-blue-300 hover:text-blue-200">
                    Create an organisation
                  </button>
                </p>
              )}
            </>
          )}

          <div className="mt-8 flex items-center justify-center gap-3 text-[12.5px] text-slate-500">
            <button
              type="button"
              onClick={() => navigate('/download')}
              className="inline-flex items-center gap-1.5 transition hover:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" /> Get the desktop app
            </button>
            <span className="lg:hidden">v{__APP_VERSION__}</span>
          </div>
        </div>
      </main>
    </div>
  );
}
