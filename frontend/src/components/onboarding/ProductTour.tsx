/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { cn } from '@/lib/utils';

interface TourStep {
  target: string | null; // data-tour id; null = centered card
  title: string;
  body: string;
  roles?: ('employee' | 'manager' | 'admin' | 'super_admin')[];
}

const STEPS: TourStep[] = [
  {
    target: null,
    title: 'Welcome to your workspace',
    body: 'This one-minute tour shows you where everything lives. Use the arrow keys to move, or press Esc to skip any time.',
  },
  {
    target: 'nav',
    title: 'Everything in one sidebar',
    body: 'My Day, Tasks, Attendance, Standups, Meetings, Projects and Leave are one click away. Collapse the sidebar with the button at the bottom when you need more room.',
  },
  {
    target: 'greeting',
    title: 'My Day is your home',
    body: 'Each morning, start here: your attendance, workload, standup and meetings for today are summarised on this page.',
  },
  {
    target: 'punch',
    title: 'Punch in and out',
    body: 'Start your shift here. The timer keeps running while you work, and you can take a break and resume with one click.',
  },
  {
    target: 'checklist',
    title: 'Your first steps',
    body: 'This checklist tracks the few things that get you fully set up. It disappears once you are done, or you can hide it.',
  },
  {
    target: 'search',
    title: 'Find anything fast',
    body: 'Press Ctrl + K to search people, tasks and pages, or to run actions like "New task" without leaving the keyboard.',
  },
  {
    target: 'nav-team',
    title: 'Manage your team',
    body: 'Add employees, assign roles and departments, and review attendance and leave requests from here.',
    roles: ['manager', 'admin', 'super_admin'],
  },
  {
    target: 'notifications',
    title: 'Stay in the loop',
    body: 'Task assignments, meeting invites and leave decisions arrive here. Turn on desktop alerts so you never miss one.',
  },
  {
    target: 'help',
    title: 'Help is always here',
    body: 'Replay this tour, see keyboard shortcuts or read what is new in WorkNex from the Help menu. That is it, you are ready!',
  },
];

const PAD = 8;

export function ProductTour() {
  const { currentUser, activeRole } = useAuthStore();
  const { tourOpen, endTour } = useOnboardingStore();
  const navigate = useNavigate();
  const location = useLocation();

  const steps = React.useMemo(
    () => STEPS.filter((s) => !s.roles || s.roles.includes(activeRole as any)),
    [activeRole]
  );
  const [index, setIndex] = React.useState(0);
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const step = steps[Math.min(index, steps.length - 1)];

  // Tour lives on My Day, where every target exists.
  React.useEffect(() => {
    if (tourOpen) {
      setIndex(0);
      if (location.pathname !== '/') navigate('/');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourOpen]);

  const measure = React.useCallback(() => {
    if (!step?.target) return setRect(null);
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!el) return setRect(null);
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    setRect(el.getBoundingClientRect());
  }, [step]);

  React.useLayoutEffect(() => {
    if (!tourOpen) return;
    measure();
    const t = setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [tourOpen, measure]);

  const finish = React.useCallback(() => endTour(currentUser.id), [endTour, currentUser.id]);
  const next = React.useCallback(() => (index >= steps.length - 1 ? finish() : setIndex((i) => i + 1)), [index, steps.length, finish]);
  const prev = React.useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  React.useEffect(() => {
    if (!tourOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourOpen, next, prev, finish]);

  if (!tourOpen || !step) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const hole = rect
    ? { x: rect.left - PAD, y: rect.top - PAD, w: rect.width + PAD * 2, h: rect.height + PAD * 2 }
    : null;

  // Card placement: right of target if room, else below, else above; centered without target.
  const CARD_W = 340;
  const CARD_H = 200;
  let cardStyle: React.CSSProperties;
  if (!hole) {
    cardStyle = { left: vw / 2 - CARD_W / 2, top: vh / 2 - CARD_H / 2 };
  } else if (hole.x + hole.w + 16 + CARD_W < vw && (hole.h < vh * 0.6 || hole.x < vw / 3)) {
    // Right of the target; tall targets (the sidebar) get the card near their top third.
    const top = hole.h > vh * 0.6 ? hole.y + 72 : hole.y;
    cardStyle = { left: hole.x + hole.w + 16, top: Math.min(Math.max(16, top), vh - CARD_H - 16) };
  } else if (hole.y + hole.h + 16 + CARD_H < vh) {
    cardStyle = { left: Math.min(Math.max(16, hole.x), vw - CARD_W - 16), top: hole.y + hole.h + 16 };
  } else {
    cardStyle = { left: Math.min(Math.max(16, hole.x), vw - CARD_W - 16), top: Math.max(16, hole.y - CARD_H - 16) };
  }

  return createPortal(
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Product tour">
      {/* Dimmed backdrop with a cut-out around the target */}
      <svg className="absolute inset-0 h-full w-full" onClick={finish}>
        <defs>
          <mask id="wnx-tour-mask">
            <rect width="100%" height="100%" fill="white" />
            {hole && <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx="12" fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgb(3 5 12 / 0.72)" mask="url(#wnx-tour-mask)" />
      </svg>
      {hole && (
        <div
          className="pointer-events-none absolute rounded-xl ring-2 ring-blue-400/80 shadow-glow transition-all duration-300"
          style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }}
        />
      )}

      <div
        key={index}
        className="absolute w-[340px] rounded-2xl border border-line-strong bg-surface p-5 shadow-pop animate-scale-in"
        style={cardStyle}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
            Step {index + 1} of {steps.length}
          </span>
          <button
            onClick={finish}
            className="rounded-md p-1 text-slate-500 hover:bg-elevated hover:text-slate-200"
            aria-label="Skip tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h3 className="text-base font-bold text-white">{step.title}</h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">{step.body}</p>

        <div className="mt-5 flex items-center justify-between">
          <div className="flex gap-1.5">
            {steps.map((_, i) => (
              <span
                key={i}
                className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-5 bg-blue-400' : 'w-1.5 bg-line-strong')}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {index > 0 ? (
              <button
                onClick={prev}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-elevated"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            ) : (
              <button onClick={finish} className="h-8 rounded-lg px-2.5 text-xs font-medium text-slate-400 hover:bg-elevated hover:text-slate-200">
                Skip tour
              </button>
            )}
            <button
              onClick={next}
              autoFocus
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-glow hover:bg-blue-500"
            >
              {index === steps.length - 1 ? (
                <>
                  Finish <Check className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Next <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
