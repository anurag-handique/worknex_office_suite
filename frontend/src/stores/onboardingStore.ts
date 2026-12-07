/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Per-user onboarding progress, kept on this device. */
export interface UserOnboarding {
  /** First-login setup (password + welcome) finished or skipped. */
  welcomeDone: boolean;
  /** Guided tour finished or skipped. */
  tourDone: boolean;
  /** Getting-started checklist hidden by the user. */
  checklistDismissed: boolean;
  /** Checklist items the user completed manually (e.g. "explored tasks"). */
  checklist: Record<string, boolean>;
  /** Hints the user closed. */
  hintsDismissed: Record<string, boolean>;
  /** App version whose "What's new" the user has seen. */
  lastSeenVersion: string | null;
}

const EMPTY: UserOnboarding = {
  welcomeDone: false,
  tourDone: false,
  checklistDismissed: false,
  checklist: {},
  hintsDismissed: {},
  lastSeenVersion: null,
};

interface OnboardingState {
  users: Record<string, UserOnboarding>;
  /** Transient UI state (not persisted). */
  tourOpen: boolean;
  welcomeOpen: boolean;
  whatsNewOpen: boolean;

  get: (userId: string) => UserOnboarding;
  update: (userId: string, patch: Partial<UserOnboarding>) => void;
  markChecklist: (userId: string, item: string) => void;
  dismissHint: (userId: string, hint: string) => void;
  startTour: () => void;
  endTour: (userId: string) => void;
  setWelcomeOpen: (open: boolean) => void;
  setWhatsNewOpen: (open: boolean) => void;
  resetFor: (userId: string) => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set, get) => ({
      users: {},
      tourOpen: false,
      welcomeOpen: false,
      whatsNewOpen: false,

      get: (userId) => ({ ...EMPTY, ...(get().users[userId] || {}) }),
      update: (userId, patch) =>
        set((s) => ({ users: { ...s.users, [userId]: { ...EMPTY, ...(s.users[userId] || {}), ...patch } } })),
      markChecklist: (userId, item) => {
        const cur = get().get(userId);
        if (cur.checklist[item]) return;
        get().update(userId, { checklist: { ...cur.checklist, [item]: true } });
      },
      dismissHint: (userId, hint) => {
        const cur = get().get(userId);
        get().update(userId, { hintsDismissed: { ...cur.hintsDismissed, [hint]: true } });
      },
      startTour: () => set({ tourOpen: true, welcomeOpen: false, whatsNewOpen: false }),
      endTour: (userId) => {
        set({ tourOpen: false });
        get().update(userId, { tourDone: true });
      },
      setWelcomeOpen: (open) => set({ welcomeOpen: open }),
      setWhatsNewOpen: (open) => set({ whatsNewOpen: open }),
      resetFor: (userId) => set((s) => ({ users: { ...s.users, [userId]: { ...EMPTY } } })),
    }),
    {
      name: 'worknex_onboarding',
      partialize: (s) => ({ users: s.users }),
    }
  )
);
