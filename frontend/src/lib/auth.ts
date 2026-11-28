'use client';

import { useSyncExternalStore, useEffect } from 'react';
import { serverApi, ServerUser, TrialStatus, UserPlanId } from '@/lib/api';
import { getRole, isAdmin } from '@/lib/role';

export interface NothiUser {
  id: string;
  name: string;
  email: string;
  chamber?: string;
  barNumber?: string;
  plan: UserPlanId;
  trialStatus: TrialStatus;
  messageAllowance: number;
  messagesUsed: number;
  remainingMessages: number;
  trialRequestedAt?: number | null;
  trialReason?: string | null;
  isSuperAdmin?: boolean;
  role: 'admin' | 'user';
}

function mapServerUser(serverUser: ServerUser, fallbackChamber?: string): NothiUser {
  const normalizedRole = getRole(serverUser) || 'user';
  const plan: UserPlanId = normalizedRole === 'admin' ? 'pro' : (serverUser.plan || 'free');
  const trialStatus: TrialStatus = normalizedRole === 'admin' ? 'approved' : (serverUser.trialStatus || 'none');
  const messageAllowance = Number(serverUser.messageAllowance ?? (plan === 'pro' ? 999999 : 0));
  const messagesUsed = Number(serverUser.messagesUsed ?? 0);
  const remainingMessages = Number(
    serverUser.remainingMessages ?? Math.max(0, messageAllowance - messagesUsed)
  );
  return {
    id: serverUser.id,
    name: serverUser.name || serverUser.username.split('@')[0],
    email: serverUser.username,
    chamber: fallbackChamber || (normalizedRole === 'admin' ? 'Chamber Administrator' : 'Chamber Counsel'),
    plan,
    trialStatus,
    messageAllowance,
    messagesUsed,
    remainingMessages,
    trialRequestedAt: serverUser.trialRequestedAt ?? null,
    trialReason: serverUser.trialReason ?? null,
    isSuperAdmin: Boolean(serverUser.isSuperAdmin),
    role: normalizedRole,
  };
}

const STORAGE_KEY = 'nothi_ai_user_v1';
const EVENT_NAME = 'nothi_auth_changed';

export function getStoredUser(): NothiUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearChatCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem('nothi_ai_chat_v1');
    localStorage.removeItem('nothi_ai_sessions_v4');
    localStorage.removeItem('nothi_ai_active_session_v4');
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('nothi_ai_sessions_') || key.startsWith('nothi_ai_active_session_'))) {
        localStorage.removeItem(key);
      }
    }
  } catch (err) {
    console.warn('Could not clear chat caches:', err);
  }
}

export function setStoredUser(user: NothiUser): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getStoredUser();
    if (existing && existing.id !== user.id) {
      clearChatCaches();
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch (err) {
    console.error('Failed to save user session:', err);
  }
}

export function clearStoredUser(): void {
  if (typeof window === 'undefined') return;
  try {
    cachedUserJson = null;
    cachedUserObj = null;
    sessionChecked = false;
    localStorage.removeItem(STORAGE_KEY);
    clearChatCaches();
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch (err) {
    console.error('Failed to clear user session:', err);
  }
}

function subscribe(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handlePageShow = (e: PageTransitionEvent) => {
    if (e.persisted) {
      sessionChecked = false;
      callback();
    }
  };
  window.addEventListener(EVENT_NAME, callback);
  window.addEventListener('storage', callback);
  window.addEventListener('pageshow', handlePageShow);
  return () => {
    window.removeEventListener(EVENT_NAME, callback);
    window.removeEventListener('storage', callback);
    window.removeEventListener('pageshow', handlePageShow);
  };
}

let cachedUserJson: string | null = null;
let cachedUserObj: NothiUser | null = null;

function getSnapshot(): NothiUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== cachedUserJson) {
      cachedUserJson = raw;
      cachedUserObj = raw ? JSON.parse(raw) : null;
    }
    return cachedUserObj;
  } catch {
    return null;
  }
}

function getServerSnapshot(): NothiUser | null {
  return null;
}

let sessionChecked = false;
let sessionLoading = true;
const loadingListeners = new Set<() => void>();

function notifyLoading() {
  loadingListeners.forEach((cb) => cb());
}

function subscribeLoading(cb: () => void) {
  loadingListeners.add(cb);
  return () => {
    loadingListeners.delete(cb);
  };
}

function getLoadingSnapshot() {
  return sessionLoading;
}

function getLoadingServerSnapshot() {
  return true;
}

export function useAuth() {
  const user = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isLoading = useSyncExternalStore(subscribeLoading, getLoadingSnapshot, getLoadingServerSnapshot);

  // Synchronize session with backend httpOnly cookie on client mount
  useEffect(() => {
    if (typeof window === 'undefined' || sessionChecked) {
      if (sessionChecked && sessionLoading) {
        sessionLoading = false;
        notifyLoading();
      }
      return;
    }
    sessionChecked = true;
    sessionLoading = true;
    notifyLoading();

    serverApi.auth
      .getSession()
      .then(({ user: serverUser }) => {
        if (serverUser) {
          const cached = getStoredUser();
          const current = cached?.id === serverUser.id ? cached : null;
          setStoredUser(mapServerUser(serverUser, current?.chamber));
        } else if (getStoredUser()) {
          clearStoredUser();
        }
      })
      .catch((err) => {
        console.warn('Could not verify server auth session:', err);
      })
      .finally(() => {
        sessionLoading = false;
        notifyLoading();
      });
  }, []);

  const refreshSession = async (): Promise<NothiUser | null> => {
    const { user: serverUser } = await serverApi.auth.getSession();
    if (!serverUser) {
      clearStoredUser();
      return null;
    }
    const cached = getStoredUser();
    const mapped = mapServerUser(serverUser, cached?.id === serverUser.id ? cached.chamber : undefined);
    setStoredUser(mapped);
    return mapped;
  };

  const signIn = async (credentials: { email: string; password: string; acknowledgeScope: boolean; name?: string; chamber?: string }) => {
    const { user: serverUser } = await serverApi.auth.signIn({
      username: credentials.email,
      password: credentials.password,
      acknowledgeScope: credentials.acknowledgeScope,
    });

    const authUser = mapServerUser(serverUser, credentials.chamber);
    if (credentials.name && credentials.name.trim().length > 2) {
      authUser.name = credentials.name.trim();
    }

    setStoredUser(authUser);
    return authUser;
  };

  const register = async (credentials: { email: string; password: string; acknowledgeScope: boolean; name: string; chamber?: string }) => {
    const { user: serverUser } = await serverApi.auth.register({
      email: credentials.email,
      name: credentials.name,
      password: credentials.password,
      acknowledgeScope: credentials.acknowledgeScope,
    });

    const authUser = mapServerUser(serverUser, credentials.chamber);
    if (credentials.name && credentials.name.trim()) {
      authUser.name = credentials.name.trim();
    }

    setStoredUser(authUser);
    return authUser;
  };

  const signOut = async () => {
    try {
      await serverApi.auth.signOut();
    } catch (err) {
      console.warn('Server sign-out request failed:', err);
    } finally {
      clearStoredUser();
    }
  };

  const updateProfile = async (data: { name?: string; currentPassword?: string; newPassword?: string }) => {
    const res = await serverApi.auth.updateProfile(data);
    const current = getStoredUser();
    const updated = mapServerUser(res.user, current?.chamber);
    setStoredUser(updated);
    return res;
  };

  const requestTrial = async (reason: string) => {
    const res = await serverApi.user.requestTrial(reason);
    const current = getStoredUser();
    const updated = mapServerUser(res.user, current?.chamber);
    setStoredUser(updated);
    return res;
  };

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    isAdmin: isAdmin(user),
    signIn,
    register,
    signOut,
    updateProfile,
    refreshSession,
    requestTrial,
  };
}
