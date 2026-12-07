/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { CommandPalette } from './CommandPalette';
import { CreateTaskModal } from '@/components/shared/CreateTaskModal';
import { ApplyLeaveModal } from '@/components/shared/ApplyLeaveModal';
import { SubmitStandupModal } from '@/components/shared/SubmitStandupModal';
import { ScheduleMeetingModal } from '@/components/shared/ScheduleMeetingModal';
import { LoginModal } from '@/components/shared/LoginModal';
import { PunchLocationModal } from '@/components/shared/PunchLocationModal';
import { KeyboardShortcutsModal } from '@/components/shared/KeyboardShortcutsModal';
import { WelcomeFlow } from '@/components/onboarding/WelcomeFlow';
import { ProductTour } from '@/components/onboarding/ProductTour';
import { WhatsNewDialog } from '@/components/onboarding/WhatsNewDialog';
import { useAuthStore } from '@/stores/authStore';
import { useDataStore } from '@/stores/dataStore';
import { useUIStore } from '@/stores/uiStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useAttendanceReminder } from '@/hooks/useAttendanceReminder';
import { formatWorkingDuration, toDateKey } from '@/lib/utils';
import { Clock } from 'lucide-react';

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuthStore();
  const { attendance, tasks, subscribeToRealtimeNotifications } = useDataStore();
  const {
    densityMode,
    themePreset,
    accentColor,
    fontFamily,
    reducedMotion,
    setShortcutsModalOpen,
  } = useUIStore();

  // Initialize universal hotkeys listener
  useKeyboardShortcuts();

  // Initialize evening auto-reminder for unfinished punches
  useAttendanceReminder();

  // Initialize Supabase Realtime WebSocket listener for live cross-device push notifications
  React.useEffect(() => {
    const unsubscribe = subscribeToRealtimeNotifications(currentUser.id);
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [currentUser.id, subscribeToRealtimeNotifications]);

  const todayStr = toDateKey();
  const todayAtt = attendance.find(
    (a) => a.employee_id === currentUser.id && a.date === todayStr
  );
  const isClockedIn = Boolean(todayAtt && !todayAtt.clock_out);
  const isShiftCompleted = Boolean(todayAtt?.clock_in && todayAtt?.clock_out);

  const pendingTasksCount = tasks.filter(
    (t) => t.assignee_id === currentUser.id && t.status !== 'done'
  ).length;

  return (
    <div
      data-density={densityMode}
      data-theme={themePreset}
      data-accent={accentColor}
      data-font={fontFamily}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="flex h-screen w-screen select-none flex-col overflow-hidden bg-app font-sans text-slate-200 antialiased"
    >
      {/* Main Workspace Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        <Sidebar />

        {/* Center Workspace Viewport */}
        <div className="flex flex-1 flex-col overflow-hidden bg-app">
          {/* Desktop TopBar / Viewport Toolbar */}
          <TopBar />

          {/* Viewport Canvas */}
          <main className="flex-1 overflow-y-auto bg-app px-6 py-6">
            <div className="mx-auto max-w-[1440px] animate-fade-in" key={location.pathname}>
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      {/* Status bar */}
      <div className="z-40 flex h-7 w-full items-center justify-between border-t border-line bg-app px-4 text-[11.5px] text-slate-500">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${isClockedIn ? 'bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153/0.8)]' : isShiftCompleted ? 'bg-emerald-600' : 'bg-slate-600'}`}
            />
            <Clock className="h-3 w-3" />
            {isShiftCompleted
              ? `Shift completed · ${formatWorkingDuration(todayAtt?.clock_in, todayAtt?.clock_out)}`
              : isClockedIn
              ? `On shift · ${formatWorkingDuration(todayAtt?.clock_in, null)}`
              : 'Off duty'}
          </span>
          <span>
            {pendingTasksCount} {pendingTasksCount === 1 ? 'task' : 'tasks'} pending
          </span>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setShortcutsModalOpen(true)}
            className="flex items-center gap-1.5 transition-colors hover:text-slate-200"
            title="Keyboard shortcuts (?)"
          >
            <kbd className="rounded border border-line-strong bg-elevated px-1.5 text-[10.5px] text-slate-300">?</kbd>
            Shortcuts
          </button>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-line-strong bg-elevated px-1.5 text-[10.5px] text-slate-300">Ctrl K</kbd>
            Search
          </span>
          <span className="text-slate-600">v{__APP_VERSION__}</span>
        </div>
      </div>

      {/* Modals & Command Palette */}
      <LoginModal />
      <PunchLocationModal />
      <CommandPalette />
      <KeyboardShortcutsModal />
      <CreateTaskModal />
      <ApplyLeaveModal />
      <SubmitStandupModal />
      <ScheduleMeetingModal />

      {/* First-run onboarding */}
      <WelcomeFlow />
      <ProductTour />
      <WhatsNewDialog />

      {/* Non-blocking Notifications */}
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          className: 'border border-line-strong bg-surface text-slate-100 text-[13px] shadow-pop rounded-xl',
        }}
      />
    </div>
  );
}
