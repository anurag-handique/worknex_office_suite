/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

/** In-app changelog. Newest first. Shown in the "What's new" dialog. */
export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  highlights: { icon: 'sparkles' | 'compass' | 'login' | 'shield' | 'calendar' | 'bell' | 'palette' | 'zap'; title: string; body: string }[];
  fixes?: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.1.0',
    date: '7 December 2026',
    title: 'A fresh new look, and a guided start for everyone',
    highlights: [
      { icon: 'palette', title: 'Redesigned interface', body: 'A calmer, clearer WorkNex: brand indigo accents, rounded cards, readable type and a labelled sidebar you can collapse.' },
      { icon: 'compass', title: 'Guided product tour', body: 'New here? A one-minute walkthrough shows you where everything is. Restart it any time from the Help menu.' },
      { icon: 'sparkles', title: 'Getting-started checklist', body: 'Your first steps (punch in, post a standup, enable notifications) are tracked on My Day until you are set up.' },
      { icon: 'login', title: 'Better sign-in', body: 'A new sign-in screen with clear help for first-time users, Caps Lock warning, and a secure first-login setup to choose your own password.' },
    ],
    fixes: [
      'Help menu in the top bar with the tour, keyboard shortcuts and this changelog.',
    ],
  },
  {
    version: '2.0.1',
    date: '7 December 2026',
    title: 'Accurate dates and stronger security',
    highlights: [
      { icon: 'calendar', title: 'Local dates everywhere', body: 'Today is always today: the weekly timesheet, punch-ins after midnight and Saturday overrides now follow your time zone.' },
      { icon: 'shield', title: 'Role protection', body: 'Only admins can onboard employees, and only a Super Admin can create another Super Admin.' },
      { icon: 'bell', title: 'Reliable push notifications', body: 'Rebuilt delivery with signed requests and automatic clean-up of expired devices.' },
    ],
  },
];
