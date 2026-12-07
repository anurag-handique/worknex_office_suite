/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, Check, CheckSquare, ChevronRight, Clock, Compass, MessageSquareShare, Rocket, UserRound, X } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useDataStore } from '@/stores/dataStore';
import { useUIStore } from '@/stores/uiStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { getDesktopNotificationPermission, requestDesktopNotificationPermission } from '@/lib/desktopNotification';
import { cn } from '@/lib/utils';

interface Item {
  id: string;
  title: string;
  hint: string;
  icon: React.ElementType;
  done: boolean;
  action: () => void;
  cta: string;
}

/** "Get started" checklist on My Day. Hides itself when complete or dismissed. */
export function GettingStartedChecklist() {
  const navigate = useNavigate();
  const { currentUser } = useAuthStore();
  const { attendance, standupResponses, tasks } = useDataStore();
  const { setPunchModalOpen, setStandupModalOpen } = useUIStore();
  const onboarding = useOnboardingStore();
  const me = onboarding.get(currentUser.id);
  const [notifGranted, setNotifGranted] = React.useState(getDesktopNotificationPermission() === 'granted');

  const items: Item[] = [
    {
      id: 'punch',
      title: 'Punch in for the day',
      hint: 'Start your shift timer',
      icon: Clock,
      done: attendance.some((a) => a.employee_id === currentUser.id),
      action: () => setPunchModalOpen(true, 'in'),
      cta: 'Punch in',
    },
    {
      id: 'standup',
      title: 'Post your first standup',
      hint: 'Yesterday, today, blockers',
      icon: MessageSquareShare,
      done: standupResponses.some((r) => r.employee_id === currentUser.id),
      action: () => setStandupModalOpen(true),
      cta: 'Post',
    },
    {
      id: 'tasks',
      title: 'Open your task board',
      hint: 'See what is assigned to you',
      icon: CheckSquare,
      done: Boolean(me.checklist.tasks) || tasks.some((t) => t.reporter_id === currentUser.id),
      action: () => {
        onboarding.markChecklist(currentUser.id, 'tasks');
        navigate('/tasks');
      },
      cta: 'Open',
    },
    {
      id: 'notifications',
      title: 'Turn on notifications',
      hint: 'Alerts for tasks and meetings',
      icon: BellRing,
      done: notifGranted,
      action: async () => setNotifGranted((await requestDesktopNotificationPermission()) === 'granted'),
      cta: 'Enable',
    },
    {
      id: 'profile',
      title: 'Complete your profile',
      hint: 'Add your phone and photo',
      icon: UserRound,
      done: Boolean(me.checklist.profile) || Boolean(currentUser.phone),
      action: () => {
        onboarding.markChecklist(currentUser.id, 'profile');
        navigate('/settings');
      },
      cta: 'Edit',
    },
    {
      id: 'tour',
      title: 'Take the product tour',
      hint: 'One minute, nine stops',
      icon: Compass,
      done: me.tourDone,
      action: () => onboarding.startTour(),
      cta: 'Start',
    },
  ];

  const doneCount = items.filter((i) => i.done).length;
  const pct = Math.round((doneCount / items.length) * 100);

  if (me.checklistDismissed || doneCount === items.length) return null;

  return (
    <section data-tour="checklist" className="wnx-card relative overflow-hidden p-5 animate-rise-in">
      <div className="wnx-mesh pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl wnx-brand-gradient text-white shadow-glow">
            <Rocket className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-[15px] font-bold text-white">Get started with WorkNex</h2>
            <p className="text-xs text-slate-400">
              {doneCount} of {items.length} done · finish these to get the most out of your workspace
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden w-40 sm:block">
            <div className="h-1.5 overflow-hidden rounded-full bg-line-strong">
              <div className="h-full rounded-full wnx-brand-gradient transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-300">{pct}%</span>
          <button
            onClick={() => onboarding.update(currentUser.id, { checklistDismissed: true })}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-elevated hover:text-slate-200"
            title="Hide checklist"
            aria-label="Hide checklist"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={item.done ? undefined : item.action}
              disabled={item.done}
              className={cn(
                'group flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition',
                item.done
                  ? 'border-emerald-500/20 bg-emerald-500/[0.06]'
                  : 'border-line-strong/80 bg-elevated/60 hover:border-blue-400/50 hover:bg-elevated'
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                  item.done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-500/15 text-blue-300'
                )}
              >
                {item.done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('block text-[13px] font-semibold', item.done ? 'text-slate-400 line-through decoration-slate-600' : 'text-white')}>
                  {item.title}
                </span>
                <span className="block truncate text-[11.5px] text-slate-400">{item.hint}</span>
              </span>
              {!item.done && (
                <span className="flex items-center gap-0.5 text-[11.5px] font-semibold text-blue-300 opacity-80 group-hover:opacity-100">
                  {item.cta} <ChevronRight className="h-3.5 w-3.5" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
