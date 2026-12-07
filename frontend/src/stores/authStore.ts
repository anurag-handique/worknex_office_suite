/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '@supabase/supabase-js';
import { Organization, Profile, UserRole } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useDataStore } from './dataStore';
import appIcon from '../assets/app-icon.png';

export const DEFAULT_USER: Profile = {
  id: 'usr-default',
  user_id: 'usr-default',
  email: 'admin@worknex.app',
  full_name: 'Super Admin',
  role: 'super_admin',
  designation_title: 'Chief Technology Officer & Founder',
  employment_status: 'active',
  joining_date: '2024-01-01',
  avatar_url: appIcon,
  work_location: 'Headquarters',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export interface SignUpInput {
  orgName: string;
  fullName: string;
  email: string;
  password: string;
}

export interface SignUpResult {
  success: boolean;
  /** True when Supabase sent a confirmation email and no session exists yet. */
  needsConfirmation?: boolean;
  error?: string;
}

interface AuthState {
  currentUser: Profile;
  organization: Organization | null;
  isPlatformAdmin: boolean;
  isAuthenticated: boolean;
  activeRole: UserRole;
  isLoadingAuth: boolean;
  authError: string | null;
  setCurrentUser: (user: Profile | null) => void;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signUpOrganization: (input: SignUpInput) => Promise<SignUpResult>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
  updateOrganization: (updates: Pick<Partial<Organization>, 'name' | 'timezone'>) => Promise<{ success: boolean; error?: string }>;
  refreshWorkspace: () => Promise<void>;
  initAuth: () => Promise<void>;
}

const NOT_LINKED =
  'This account is not part of any WorkNex organisation yet. Ask your administrator to add you, or create a new organisation.';

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Wipe cached records so one organisation's data never shows in another's session. */
async function clearCachedWorkspace() {
  useDataStore.getState().clearWorkspaceData();
}

type WorkspaceResult =
  | { ok: true; profile: Profile; organization: Organization | null; isPlatformAdmin: boolean }
  | { ok: false; error: string };

/**
 * Finds the signed-in user's profile. On the very first sign-in after a
 * self-service sign-up, the organisation is created here from the details the
 * user gave when signing up (stored in their auth metadata).
 */
let inflightWorkspace: { userId: string; promise: Promise<WorkspaceResult> } | null = null;

/** Sign-in and the auth listener both load the workspace; share one request per user. */
function loadWorkspace(user: User): Promise<WorkspaceResult> {
  if (inflightWorkspace?.userId === user.id) return inflightWorkspace.promise;
  const promise = fetchWorkspace(user).finally(() => {
    if (inflightWorkspace?.promise === promise) inflightWorkspace = null;
  });
  inflightWorkspace = { userId: user.id, promise };
  return promise;
}

async function fetchWorkspace(user: User): Promise<WorkspaceResult> {
  if (!supabase) return { ok: false, error: NOT_LINKED };

  const fetchProfile = async (): Promise<Profile | null> => {
    const byId = await supabase!.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
    // A failed request (e.g. offline) must not be mistaken for "no organisation".
    if (byId.error) throw new Error(byId.error.message);
    if (byId.data) return byId.data as Profile;
    if (!user.email) return null;
    const byEmail = await supabase!.from('profiles').select('*').eq('email', user.email).maybeSingle();
    return (byEmail.data as Profile) ?? null;
  };

  let profile = await fetchProfile();

  const meta = user.user_metadata || {};
  if (!profile && typeof meta.org_name === 'string' && meta.org_name.trim()) {
    const { error } = await supabase.rpc('provision_organization', {
      p_org_name: meta.org_name,
      p_full_name: meta.full_name ?? null,
      p_timezone: meta.timezone ?? browserTimezone(),
    });
    if (error) return { ok: false, error: error.message };
    profile = await fetchProfile();
  }

  if (!profile) return { ok: false, error: NOT_LINKED };

  let organization: Organization | null = null;
  let isPlatformAdmin = false;
  const { data: ws } = await supabase.rpc('get_my_workspace');
  if (ws) {
    organization = (ws as any).organization ?? null;
    isPlatformAdmin = !!(ws as any).is_platform_admin;
  }

  if (organization?.status === 'suspended') {
    return { ok: false, error: 'This organisation has been suspended. Please contact WorkNex support.' };
  }

  return { ok: true, profile, organization, isPlatformAdmin };
}

function friendlyAuthError(message: string | undefined, status?: number): string {
  const m = (message || '').toLowerCase();
  if (m.includes('email not confirmed')) {
    return 'Please confirm your email first. Open the link we sent to your inbox, then sign in.';
  }
  if (m.includes('invalid login credentials') || m.includes('invalid credentials') || m.includes('user not found')) {
    return 'Invalid credentials: The email or password entered is incorrect.';
  }
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('user already exists')) {
    return 'An account with this email already exists. Sign in instead.';
  }
  if (m.includes('password') && (m.includes('at least') || m.includes('weak') || m.includes('short'))) {
    return message || 'Please choose a stronger password.';
  }
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) {
    return 'New sign-ups are currently turned off. Please try again later.';
  }
  if (m.includes('too many requests') || m.includes('rate limit') || status === 429) {
    return 'Too many attempts. Please wait a minute before trying again.';
  }
  if (status === 500 || m.includes('database error')) {
    return 'Authentication service unavailable. Please try again later.';
  }
  return message || 'Unable to sign in. Please try again.';
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => {
      const applyWorkspace = async (ws: Extract<WorkspaceResult, { ok: true }>) => {
        // A different person on this device: drop the previous person's cached data.
        const previous = get().currentUser;
        if (previous && previous.id !== ws.profile.id) await clearCachedWorkspace();
        set({
          currentUser: ws.profile,
          organization: ws.organization,
          isPlatformAdmin: ws.isPlatformAdmin,
          activeRole: ws.profile.role,
          isAuthenticated: true,
          isLoadingAuth: false,
          authError: null,
        });
      };

      return {
        currentUser: DEFAULT_USER,
        organization: null,
        isPlatformAdmin: false,
        isAuthenticated: false,
        activeRole: 'employee',
        isLoadingAuth: true,
        authError: null,

        setCurrentUser: (user: Profile | null) =>
          set({
            currentUser: user || DEFAULT_USER,
            activeRole: user?.role || 'employee',
            isAuthenticated: !!user,
            isLoadingAuth: false,
          }),

        initAuth: async () => {
          if (!supabase || !isSupabaseConfigured) {
            set({ isLoadingAuth: false });
            return;
          }

          // Let a previously signed-in user straight in while we re-check in the background.
          if (get().isAuthenticated) set({ isLoadingAuth: false });

          try {
            const {
              data: { session },
            } = await supabase.auth.getSession();

            if (!session?.user) {
              if (get().isAuthenticated) {
                await clearCachedWorkspace();
                set({ isAuthenticated: false, organization: null, isPlatformAdmin: false });
              }
              set({ isLoadingAuth: false });
              return;
            }

            const ws = await loadWorkspace(session.user);
            if (ws.ok) {
              await applyWorkspace(ws);
              return;
            }
            if (ws.error === NOT_LINKED || ws.error.includes('suspended')) {
              await supabase.auth.signOut().catch(() => {});
              await clearCachedWorkspace();
              set({ isAuthenticated: false, organization: null, isPlatformAdmin: false, authError: ws.error });
            }
          } catch (err) {
            // Offline: keep the persisted session so attendance still works.
            console.warn('Auth session check warning:', err);
          }
          set({ isLoadingAuth: false });
        },

        login: async (email: string, password: string) => {
          set({ isLoadingAuth: true, authError: null });

          const cleanEmail = email.trim().toLowerCase();
          const cleanPassword = password.trim();

          if (!cleanEmail || !cleanPassword) {
            const error = 'Email and password are required';
            set({ isLoadingAuth: false, authError: error });
            return { success: false, error };
          }

          if (!supabase || !isSupabaseConfigured) {
            const error = 'Invalid credentials: The email or password entered is incorrect.';
            set({ isLoadingAuth: false, authError: error });
            return { success: false, error };
          }

          try {
            const { data, error } = await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password: cleanPassword,
            });

            if (error || !data?.user) {
              const msg = friendlyAuthError(error?.message, error?.status);
              set({ isLoadingAuth: false, authError: msg });
              return { success: false, error: msg };
            }

            const ws = await loadWorkspace(data.user);
            if (!ws.ok) {
              await supabase.auth.signOut().catch(() => {});
              set({ isLoadingAuth: false, authError: ws.error });
              return { success: false, error: ws.error };
            }

            await applyWorkspace(ws);
            return { success: true };
          } catch (err) {
            console.error('Authentication exception:', err);
            const msg = 'Authentication service unavailable. Please try again later.';
            set({ isLoadingAuth: false, authError: msg });
            return { success: false, error: msg };
          }
        },

        signUpOrganization: async ({ orgName, fullName, email, password }) => {
          if (!supabase || !isSupabaseConfigured) {
            return { success: false, error: 'Sign-up needs a WorkNex cloud connection.' };
          }

          const cleanOrg = orgName.trim().replace(/\s+/g, ' ');
          const cleanName = fullName.trim().replace(/\s+/g, ' ');
          const cleanEmail = email.trim().toLowerCase();

          if (cleanOrg.length < 2 || cleanOrg.length > 80) {
            return { success: false, error: 'Organisation name must be 2 to 80 characters.' };
          }
          if (!cleanName) return { success: false, error: 'Please enter your name.' };
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return { success: false, error: 'Please enter a valid work email.' };
          }
          if (password.length < 8) {
            return { success: false, error: 'Password must be at least 8 characters.' };
          }

          const origin = window.location.origin;
          const redirect = /^https?:/.test(origin) ? origin : undefined;

          try {
            const { data, error } = await supabase.auth.signUp({
              email: cleanEmail,
              password,
              options: {
                emailRedirectTo: redirect,
                data: {
                  full_name: cleanName,
                  org_name: cleanOrg,
                  timezone: browserTimezone(),
                  // They chose this password themselves; skip the "set a new password" step.
                  password_changed: true,
                },
              },
            });

            if (error) return { success: false, error: friendlyAuthError(error.message, error.status) };

            // Supabase hides existing accounts by returning a user with no identities.
            if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
              return { success: false, error: 'An account with this email already exists. Sign in instead.' };
            }

            if (!data.session || !data.user) return { success: true, needsConfirmation: true };

            // Email confirmation is off for this project: set the workspace up right away.
            set({ isLoadingAuth: true });
            const ws = await loadWorkspace(data.user);
            if (!ws.ok) {
              await supabase.auth.signOut().catch(() => {});
              set({ isLoadingAuth: false });
              return { success: false, error: ws.error };
            }
            await applyWorkspace(ws);
            return { success: true };
          } catch (err) {
            console.error('Sign-up exception:', err);
            return { success: false, error: 'Sign-up service unavailable. Please try again later.' };
          }
        },

        logout: async () => {
          if (supabase && isSupabaseConfigured) {
            await supabase.auth.signOut().catch(() => {});
            await clearCachedWorkspace();
          }
          set({
            isAuthenticated: false,
            authError: null,
            organization: null,
            isPlatformAdmin: false,
          });
        },

        refreshWorkspace: async () => {
          if (!supabase || !isSupabaseConfigured || !get().isAuthenticated) return;
          const { data } = await supabase.rpc('get_my_workspace');
          if (data) {
            set({
              organization: (data as any).organization ?? null,
              isPlatformAdmin: !!(data as any).is_platform_admin,
            });
          }
        },

        updateOrganization: async (updates) => {
          const org = get().organization;
          if (!org) return { success: false, error: 'No organisation loaded.' };
          const payload: Record<string, string> = {};
          if (updates.name !== undefined) {
            const name = updates.name.trim().replace(/\s+/g, ' ');
            if (name.length < 2 || name.length > 80) {
              return { success: false, error: 'Organisation name must be 2 to 80 characters.' };
            }
            payload.name = name;
          }
          if (updates.timezone !== undefined) payload.timezone = updates.timezone;
          if (!supabase || !isSupabaseConfigured) {
            set({ organization: { ...org, ...payload } });
            return { success: true };
          }
          const { data, error } = await supabase
            .from('organizations')
            .update(payload)
            .eq('id', org.id)
            .select('id,name,slug,timezone,country,logo_url,plan,status')
            .maybeSingle();
          if (error) return { success: false, error: error.message };
          if (!data) return { success: false, error: 'Only a Super Admin can change organisation settings.' };
          set({ organization: data as Organization });
          return { success: true };
        },

        updateProfile: async (updates: Partial<Profile>) => {
          const { currentUser } = get();
          if (!currentUser) return;
          const updated = { ...currentUser, ...updates, updated_at: new Date().toISOString() };
          set({ currentUser: updated });

          if (supabase && isSupabaseConfigured && currentUser.id) {
            try {
              const allowedCols = [
                'email',
                'full_name',
                'avatar_url',
                'phone',
                'department_id',
                'designation_id',
                'manager_id',
                'role',
                'employment_status',
                'joining_date',
                'address',
                'emergency_contact',
                'work_location',
                'updated_at',
              ];
              const dbPayload: Record<string, any> = {};
              for (const col of allowedCols) {
                if (col in updates && (updates as any)[col] !== undefined) {
                  dbPayload[col] = (updates as any)[col];
                }
              }
              if (!dbPayload.updated_at) {
                dbPayload.updated_at = new Date().toISOString();
              }
              await supabase.from('profiles').update(dbPayload).eq('id', currentUser.id);
            } catch (err) {
              console.warn('Supabase auth updateProfile error:', err);
            }
          }
        },
      };
    },
    {
      name: 'worknex_auth_store',
      partialize: (state) => ({
        currentUser: state.currentUser,
        organization: state.organization,
        isPlatformAdmin: state.isPlatformAdmin,
        isAuthenticated: state.isAuthenticated,
        activeRole: state.activeRole,
      }),
    }
  )
);
