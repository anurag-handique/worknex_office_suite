/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

// One-time migration of browser storage keys from the previous product name.
// Imported first in main.tsx so it runs before the persisted stores hydrate,
// which keeps existing users signed in with their saved preferences.
const KEY_MAP: Record<string, string> = {
  tcy_auth_store: 'worknex_auth_store',
  tcy_data_store: 'worknex_data_store',
  tcy_ui_storage: 'worknex_ui_storage',
  tcy_attendance_policy: 'worknex_attendance_policy',
  tcy_cloudflare_r2_config: 'worknex_cloudflare_r2_config',
};

const OBSOLETE_KEYS = ['tcy_data_storage', 'tcy_auth_storage'];

try {
  for (const [oldKey, newKey] of Object.entries(KEY_MAP)) {
    const value = localStorage.getItem(oldKey);
    if (value !== null) {
      if (localStorage.getItem(newKey) === null) {
        localStorage.setItem(newKey, value);
      }
      localStorage.removeItem(oldKey);
    }
  }
  for (const key of OBSOLETE_KEYS) {
    localStorage.removeItem(key);
  }
} catch {
  // Storage unavailable (private mode, blocked site data): nothing to migrate.
}

export {};
