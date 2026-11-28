'use client';

import { useSyncExternalStore } from 'react';

export type WorkspaceTheme = 'paper' | 'light' | 'dark';
export type PlanId = 'free' | 'basic' | 'pro';

export interface EditablePlan {
  id: PlanId;
  name: string;
  priceMonthly: string;
  dailyQuestions: number;
  auditsPerMonth: string;
  description: string;
}

export interface RagCustomFile {
  id: string;
  name: string;
  category: string;
  sizeBytes: number;
  addedAt: number;
  excerpt: string;
}

const THEME_KEY = 'nothi_ai_theme_v1';
const PLANS_KEY = 'nothi_ai_plans_v1';
const FREE_CHAT_APPROVAL_KEY = 'nothi_ai_free_chat_enabled_v1';
const RAG_FILES_KEY = 'nothi_ai_rag_files_v1';
const PREFS_EVENT = 'nothi_workspace_prefs_changed';

export const DEFAULT_PLANS: EditablePlan[] = [
  {
    id: 'free',
    name: 'Free',
    priceMonthly: '৳0 / mo',
    dailyQuestions: 10,
    auditsPerMonth: '5 audits',
    description: 'For independent advocates exploring statutory vetting',
  },
  {
    id: 'basic',
    name: 'Basic',
    priceMonthly: '৳2,500 / mo',
    dailyQuestions: 50,
    auditsPerMonth: '60 audits',
    description: 'For solo advocates and growing legal chambers',
  },
  {
    id: 'pro',
    name: 'Pro',
    priceMonthly: '৳7,500 / mo',
    dailyQuestions: 250,
    auditsPerMonth: 'Unlimited',
    description: 'For commercial banks, financial institutions & syndicates',
  },
];

function emitPrefsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PREFS_EVENT));
  }
}

function subscribePrefs(cb: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(PREFS_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(PREFS_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

// ── Theme ──────────────────────────────────────────────────────
export function applyThemeToDocument(theme: WorkspaceTheme): void {
  if (typeof document === 'undefined') return;
  if (theme === 'paper') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

export function getStoredTheme(): WorkspaceTheme {
  if (typeof window === 'undefined') return 'paper';
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'light' || val === 'dark' ? val : 'paper';
  } catch {
    return 'paper';
  }
}

export function setStoredTheme(theme: WorkspaceTheme): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(THEME_KEY, theme);
    applyThemeToDocument(theme);
    emitPrefsChanged();
  } catch {
    // ignore
  }
}

export function useWorkspaceTheme(): [WorkspaceTheme, (t: WorkspaceTheme) => void] {
  const theme = useSyncExternalStore(
    subscribePrefs,
    getStoredTheme,
    () => 'paper' as WorkspaceTheme
  );
  return [theme, setStoredTheme];
}

// ── Per-User Avatar & Selected Plan ────────────────────────────
export function getUserAvatar(userId?: string): string | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    return localStorage.getItem(`nothi_ai_avatar_${userId}`);
  } catch {
    return null;
  }
}

export function setUserAvatar(userId: string, dataUrl: string | null): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    if (dataUrl) {
      localStorage.setItem(`nothi_ai_avatar_${userId}`, dataUrl);
    } else {
      localStorage.removeItem(`nothi_ai_avatar_${userId}`);
    }
    emitPrefsChanged();
  } catch {
    // ignore
  }
}

export function getUserPlan(userId?: string, fallback: PlanId = 'basic'): PlanId {
  if (typeof window === 'undefined' || !userId) return fallback;
  try {
    const val = localStorage.getItem(`nothi_ai_plan_${userId}`);
    return val === 'free' || val === 'basic' || val === 'pro' ? val : fallback;
  } catch {
    return fallback;
  }
}

export function setUserPlan(userId: string, plan: PlanId): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`nothi_ai_plan_${userId}`, plan);
    emitPrefsChanged();
  } catch {
    // ignore
  }
}

// ── Admin-Editable Plans ───────────────────────────────────────
let cachedPlansRaw: string | null = null;
let cachedPlansVal: EditablePlan[] = DEFAULT_PLANS;

export function getEditablePlans(): EditablePlan[] {
  if (typeof window === 'undefined') return DEFAULT_PLANS;
  try {
    const raw = localStorage.getItem(PLANS_KEY);
    if (raw !== cachedPlansRaw) {
      cachedPlansRaw = raw;
      cachedPlansVal = raw ? JSON.parse(raw) : DEFAULT_PLANS;
    }
    return cachedPlansVal;
  } catch {
    return DEFAULT_PLANS;
  }
}

export function saveEditablePlans(plans: EditablePlan[]): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(plans);
    localStorage.setItem(PLANS_KEY, raw);
    cachedPlansRaw = raw;
    cachedPlansVal = plans;
    emitPrefsChanged();
  } catch {
    // ignore
  }
}

export function useEditablePlans(): [EditablePlan[], (plans: EditablePlan[]) => void] {
  const plans = useSyncExternalStore(
    subscribePrefs,
    getEditablePlans,
    () => DEFAULT_PLANS
  );
  return [plans, saveEditablePlans];
}

// ── Free Chat Approval Toggle ──────────────────────────────────
export function getFreeChatApproved(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(FREE_CHAT_APPROVAL_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setFreeChatApproved(approved: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FREE_CHAT_APPROVAL_KEY, approved ? 'true' : 'false');
    emitPrefsChanged();
  } catch {
    // ignore
  }
}

export function useFreeChatApproved(): [boolean, (approved: boolean) => void] {
  const val = useSyncExternalStore(subscribePrefs, getFreeChatApproved, () => true);
  return [val, setFreeChatApproved];
}

// ── Admin RAG Custom Reference Files ───────────────────────────
let cachedRagRaw: string | null = null;
let cachedRagVal: RagCustomFile[] = [];

export function getRagCustomFiles(): RagCustomFile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RAG_FILES_KEY);
    if (raw !== cachedRagRaw) {
      cachedRagRaw = raw;
      cachedRagVal = raw ? JSON.parse(raw) : [];
    }
    return cachedRagVal;
  } catch {
    return [];
  }
}

export function saveRagCustomFiles(files: RagCustomFile[]): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify(files);
    localStorage.setItem(RAG_FILES_KEY, raw);
    cachedRagRaw = raw;
    cachedRagVal = files;
    emitPrefsChanged();
  } catch {
    // ignore
  }
}
