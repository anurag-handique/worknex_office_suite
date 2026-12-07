/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type DensityMode = 'comfortable' | 'compact' | 'ultra';
export type ThemePreset = 'obsidian' | 'midnight' | 'matrix' | 'amethyst';
export type AccentColor = 'indigo' | 'blue' | 'emerald' | 'violet' | 'amber' | 'rose' | 'cyan';
export type FontFamily = 'sans' | 'mono' | 'system';

interface UIState {
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  shortcutsModalOpen: boolean;
  densityMode: DensityMode;
  themePreset: ThemePreset;
  accentColor: AccentColor;
  fontFamily: FontFamily;
  reducedMotion: boolean;
  networkStatus: 'online' | 'reconnecting' | 'offline';
  activeLeaveModalOpen: boolean;
  activeTaskModalOpen: boolean;
  activeStandupModalOpen: boolean;
  activeMeetingModalOpen: boolean;
  editingMeetingId: string | null;
  activePunchModalOpen: boolean;
  punchModalMode: 'in' | 'out';
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  setDensityMode: (mode: DensityMode) => void;
  setThemePreset: (preset: ThemePreset) => void;
  setAccentColor: (accent: AccentColor) => void;
  setFontFamily: (font: FontFamily) => void;
  setReducedMotion: (enabled: boolean) => void;
  setNetworkStatus: (status: 'online' | 'reconnecting' | 'offline') => void;
  setLeaveModalOpen: (open: boolean) => void;
  setTaskModalOpen: (open: boolean) => void;
  setStandupModalOpen: (open: boolean) => void;
  setMeetingModalOpen: (open: boolean, meetingId?: string | null) => void;
  setEditingMeetingId: (id: string | null) => void;
  setPunchModalOpen: (open: boolean, mode?: 'in' | 'out') => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      commandPaletteOpen: false,
      shortcutsModalOpen: false,
      densityMode: 'comfortable',
      themePreset: 'obsidian',
      accentColor: 'indigo',
      fontFamily: 'sans',
      reducedMotion: false,
      networkStatus: 'online',
      activeLeaveModalOpen: false,
      activeTaskModalOpen: false,
      activeStandupModalOpen: false,
      activeMeetingModalOpen: false,
      editingMeetingId: null,
      activePunchModalOpen: false,
      punchModalMode: 'in',

      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
      setDensityMode: (mode) => set({ densityMode: mode }),
      setThemePreset: (preset) => set({ themePreset: preset }),
      setAccentColor: (accent) => set({ accentColor: accent }),
      setFontFamily: (font) => set({ fontFamily: font }),
      setReducedMotion: (enabled) => set({ reducedMotion: enabled }),
      setNetworkStatus: (status) => set({ networkStatus: status }),
      setLeaveModalOpen: (open) => set({ activeLeaveModalOpen: open }),
      setTaskModalOpen: (open) => set({ activeTaskModalOpen: open }),
      setStandupModalOpen: (open) => set({ activeStandupModalOpen: open }),
      setMeetingModalOpen: (open, meetingId = null) =>
        set({ activeMeetingModalOpen: open, editingMeetingId: open ? meetingId : null }),
      setEditingMeetingId: (id) => set({ editingMeetingId: id }),
      setPunchModalOpen: (open, mode = 'in') => set({ activePunchModalOpen: open, punchModalMode: mode }),
    }),
    {
      name: 'worknex_ui_storage',
      version: 2,
      // v2.1 redesign: move everyone to the new brand accent and default theme once.
      migrate: (persisted: any, version) => {
        if (version < 2 && persisted) {
          return { ...persisted, accentColor: 'indigo', themePreset: 'obsidian', densityMode: 'comfortable' };
        }
        return persisted;
      },
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        densityMode: state.densityMode,
        themePreset: state.themePreset,
        accentColor: state.accentColor,
        fontFamily: state.fontFamily,
        reducedMotion: state.reducedMotion,
      }),
    }
  )
);
