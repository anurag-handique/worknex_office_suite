/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Bell, CalendarDays, Compass, LogIn, Palette, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { CHANGELOG, type ChangelogEntry } from '@/lib/changelog';

const ICONS: Record<ChangelogEntry['highlights'][number]['icon'], React.ElementType> = {
  sparkles: Sparkles,
  compass: Compass,
  login: LogIn,
  shield: ShieldCheck,
  calendar: CalendarDays,
  bell: Bell,
  palette: Palette,
  zap: Zap,
};

/**
 * Shows the changelog once after the app is updated (for users who already
 * finished onboarding), and on demand from the Help menu.
 */
export function WhatsNewDialog() {
  const { currentUser, isAuthenticated } = useAuthStore();
  const { whatsNewOpen, setWhatsNewOpen, update, get, welcomeOpen, tourOpen } = useOnboardingStore();
  const [showAll, setShowAll] = React.useState(false);

  React.useEffect(() => {
    if (!isAuthenticated || !currentUser?.id) return;
    const me = get(currentUser.id);
    if (!me.welcomeDone) return; // brand-new users get the welcome flow instead
    if (me.lastSeenVersion !== __APP_VERSION__ && !welcomeOpen && !tourOpen) setWhatsNewOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, currentUser?.id]);

  if (!whatsNewOpen || !isAuthenticated) return null;

  const close = () => {
    update(currentUser.id, { lastSeenVersion: __APP_VERSION__ });
    setWhatsNewOpen(false);
    setShowAll(false);
  };

  const entries = showAll ? CHANGELOG : CHANGELOG.slice(0, 1);

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgb(3_5_12/0.75)] p-4 backdrop-blur-sm animate-fade-in"
      onClick={close}
    >
      <div
        className="relative flex max-h-[86vh] w-full max-w-[600px] flex-col overflow-hidden rounded-3xl border border-line-strong bg-surface shadow-pop animate-scale-in"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="What's new in WorkNex"
      >
        <div className="wnx-mesh pointer-events-none absolute inset-x-0 top-0 h-48 opacity-90" />
        <button
          onClick={close}
          className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-slate-400 hover:bg-elevated hover:text-white"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative overflow-y-auto px-7 pb-6 pt-7">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold text-blue-300">
            <Sparkles className="h-3.5 w-3.5" /> What's new in WorkNex
          </span>

          {entries.map((entry, idx) => (
            <section key={entry.version} className={idx > 0 ? 'mt-8 border-t border-line-strong/70 pt-6' : 'mt-4'}>
              <div className="flex items-baseline gap-3">
                <h2 className="text-xl font-extrabold text-white">{entry.title}</h2>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Version {entry.version} · {entry.date}
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {entry.highlights.map((h) => {
                  const Icon = ICONS[h.icon];
                  return (
                    <div key={h.title} className="rounded-2xl border border-line-strong/70 bg-elevated/50 p-4">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h3 className="mt-3 text-sm font-semibold text-white">{h.title}</h3>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{h.body}</p>
                    </div>
                  );
                })}
              </div>
              {entry.fixes && entry.fixes.length > 0 && (
                <ul className="mt-4 space-y-1.5">
                  {entry.fixes.map((f) => (
                    <li key={f} className="flex gap-2 text-[12.5px] text-slate-400">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" /> {f}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div className="relative flex items-center justify-between border-t border-line-strong/70 bg-app/40 px-7 py-4">
          {CHANGELOG.length > 1 ? (
            <button onClick={() => setShowAll((s) => !s)} className="text-xs font-medium text-slate-400 hover:text-white">
              {showAll ? 'Show latest only' : 'See earlier updates'}
            </button>
          ) : (
            <span />
          )}
          <button
            onClick={close}
            className="h-9 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-glow hover:bg-blue-500"
          >
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
