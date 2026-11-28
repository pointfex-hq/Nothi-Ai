'use client';

import { useSyncExternalStore } from 'react';
import { apiRequest, serverApi, ServerAdminUser, TrialStatus, UserPlanId } from '@/lib/api';

/**
 * Adapter switch:
 * - NEXT_PUBLIC_USE_MOCK_ADMIN='true' forces realistic in-memory mock data for missing endpoints.
 * - Defaults to true when missing backend endpoints are not yet deployed, and flags UI with "Demo data".
 */
export const USE_MOCK_ADMIN =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_USE_MOCK_ADMIN === 'true'
    ? true
    : false;

export type ManagedPlanId = string;

export interface PlanLimits {
  auditsPerMonth: number; // -1 = unlimited
  dailyChatQuestions: number;
  dailyTokenBudget: number;
  rateLimitPerMinute: number;
  seats: number;
  docsPerBundle: number;
}

export interface ManagedPlan {
  id: ManagedPlanId;
  name: string;
  tagline: string;
  priceMonthlyBdt: number;
  priceYearlyBdt: number;
  limits: PlanLimits;
  features: string[];
  recommended: boolean;
  active: boolean;
}

export interface PlanChangeHistoryItem {
  id: string;
  planId: ManagedPlanId;
  changedBy: string;
  changedAt: number;
  summary: string;
}

export interface KbFileRecord {
  id: string;
  title: string;
  filename: string;
  act: string;
  version: string;
  tags: string[];
  sizeBytes: number;
  mimeType: string;
  status: 'uploaded' | 'processing' | 'indexed' | 'failed';
  verifiedForCitation: boolean;
  uploadedAt: number;
  updatedAt: number;
  history: Array<{ version: string; updatedAt: number; filename: string }>;
}

export interface GovernancePolicies {
  citationLockStrict: boolean;
  maxUploadSizeMb: number;
  dataRetentionDays: number;
  maintenanceBanner: string;
}

export interface AdminManagedUser extends ServerAdminUser {
  plan: UserPlanId;
  trialStatus: TrialStatus;
  messageAllowance: number;
  messagesUsed: number;
  remainingMessages: number;
  lastActiveAt: number;
}

export interface PlanValidationError {
  field: string;
  message: string;
}

export function validateManagedPlan(plan: ManagedPlan): PlanValidationError[] {
  const errors: PlanValidationError[] = [];
  if (!plan.name.trim()) {
    errors.push({ field: 'name', message: 'Plan name is required.' });
  }
  if (!Number.isInteger(plan.priceMonthlyBdt) || plan.priceMonthlyBdt < 0) {
    errors.push({ field: 'priceMonthlyBdt', message: 'Monthly price must be a whole non-negative BDT amount.' });
  }
  if (!Number.isInteger(plan.priceYearlyBdt) || plan.priceYearlyBdt < 0) {
    errors.push({ field: 'priceYearlyBdt', message: 'Yearly price must be a whole non-negative BDT amount.' });
  }
  if (plan.priceYearlyBdt > plan.priceMonthlyBdt * 12) {
    errors.push({
      field: 'priceYearlyBdt',
      message: 'Yearly price cannot exceed 12x the monthly price.',
    });
  }
  if (plan.limits.dailyChatQuestions < 1 || plan.limits.dailyTokenBudget < 1000) {
    errors.push({ field: 'limits', message: 'Daily questions and token budget must be positive.' });
  }
  return errors;
}

export function canRemoveOrDemoteAdmin(
  users: Array<Pick<ServerAdminUser, 'id' | 'role' | 'status'>>,
  currentAdminId: string,
  targetUserId: string,
  action: 'delete' | 'demote' | 'suspend'
): { allowed: boolean; reason?: string } {
  if (targetUserId === currentAdminId) {
    return {
      allowed: false,
      reason: `You cannot ${action} your own administrator account.`,
    };
  }
  const target = users.find((u) => u.id === targetUserId);
  if (target && target.role === 'admin') {
    const activeAdmins = users.filter((u) => u.role === 'admin' && u.status === 'active');
    if (activeAdmins.length <= 1 && activeAdmins.some((a) => a.id === targetUserId)) {
      return {
        allowed: false,
        reason: 'The last remaining active administrator cannot be removed or demoted.',
      };
    }
  }
  return { allowed: true };
}

export function validateKbUploadFile(file: { name: string; size: number }): string | null {
  const MAX_BYTES = 15 * 1024 * 1024;
  const ALLOWED = /\.(pdf|docx|txt|md|json)$/i;
  if (!ALLOWED.test(file.name)) {
    return `"${file.name}" is not a supported file type. Upload PDF, DOCX, TXT, MD, or JSON.`;
  }
  if (file.size > MAX_BYTES) {
    return `"${file.name}" exceeds the 15 MB limit.`;
  }
  if (file.size === 0) {
    return `"${file.name}" is empty.`;
  }
  return null;
}

// ── Single Source of Truth Store for Plans & Mock State ────────
const PLANS_STORAGE_KEY = 'nothi_managed_plans_v2';
const HISTORY_STORAGE_KEY = 'nothi_plan_history_v2';
const KB_STORAGE_KEY = 'nothi_kb_files_v2';
const POLICIES_STORAGE_KEY = 'nothi_policies_v2';
const USER_META_STORAGE_KEY = 'nothi_admin_user_meta_v2';
const STORE_EVENT = 'nothi_admin_api_store_changed';

export const DEFAULT_MANAGED_PLANS: ManagedPlan[] = [
  {
    id: 'basic',
    name: 'Basic',
    tagline: 'For independent advocates exploring statutory vetting',
    priceMonthlyBdt: 0,
    priceYearlyBdt: 0,
    limits: {
      auditsPerMonth: 5,
      dailyChatQuestions: 10,
      dailyTokenBudget: 50000,
      rateLimitPerMinute: 5,
      seats: 1,
      docsPerBundle: 3,
    },
    features: [
      '5 document bundle audits per month',
      'Saf Kabala deed, RS/BS Khatian & NID verification',
      'Deterministic Red / Amber / Green statutory risk flags',
      'Grounded Nothi AI chat (28 verified statutory sections)',
    ],
    recommended: false,
    active: true,
  },
  {
    id: 'plus',
    name: 'Plus',
    tagline: 'For solo advocates and growing legal chambers',
    priceMonthlyBdt: 1500,
    priceYearlyBdt: 14400,
    limits: {
      auditsPerMonth: 60,
      dailyChatQuestions: 50,
      dailyTokenBudget: 250000,
      rateLimitPerMinute: 15,
      seats: 3,
      docsPerBundle: 8,
    },
    features: [
      '60 document bundle audits per month',
      'Downloadable vetting memorandum (Print/PDF ready)',
      'Lis Pendens & Land Crime statutory screening',
      'Persistent audit archive & priority chat history',
    ],
    recommended: true,
    active: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For commercial banks, financial institutions & syndicates',
    priceMonthlyBdt: 4500,
    priceYearlyBdt: 43200,
    limits: {
      auditsPerMonth: -1,
      dailyChatQuestions: 250,
      dailyTokenBudget: 1000000,
      rateLimitPerMinute: 30,
      seats: 15,
      docsPerBundle: 20,
    },
    features: [
      'Unlimited monthly document audit volume',
      'Priority multimodal OCR extraction queue',
      'Multi-user advocate team seats & role provisioning',
      'Formal bank VAT/AIT invoices & compliance SLA',
    ],
    recommended: false,
    active: true,
  },
];

const DEFAULT_KB_FILES: KbFileRecord[] = [
  {
    id: 'kb_reg_1908',
    title: 'Registration Act, 1908 — Core Sections (17, 23, 28, 49)',
    filename: 'registration_act_1908.json',
    act: 'The Registration Act, 1908',
    version: 'v1.2',
    tags: ['registration', 'saf-kabala', 'section-23'],
    sizeBytes: 48200,
    mimeType: 'application/json',
    status: 'indexed',
    verifiedForCitation: true,
    uploadedAt: Date.now() - 86400000 * 14,
    updatedAt: Date.now() - 86400000 * 2,
    history: [{ version: 'v1.0', updatedAt: Date.now() - 86400000 * 14, filename: 'registration_act_1908.json' }],
  },
  {
    id: 'kb_tpa_1882',
    title: 'Transfer of Property Act, 1882 — Title & Lis Pendens',
    filename: 'tpa_1882_sections.md',
    act: 'Transfer of Property Act, 1882',
    version: 'v1.1',
    tags: ['tpa', 'lis-pendens', 'section-52'],
    sizeBytes: 31450,
    mimeType: 'text/markdown',
    status: 'indexed',
    verifiedForCitation: true,
    uploadedAt: Date.now() - 86400000 * 10,
    updatedAt: Date.now() - 86400000,
    history: [{ version: 'v1.0', updatedAt: Date.now() - 86400000 * 10, filename: 'tpa_1882_sections.md' }],
  },
  {
    id: 'kb_circular_2025',
    title: 'Draft Land Ministry Circular — Digital Khatian Mutation',
    filename: 'draft_khatian_circular_2025.pdf',
    act: 'SAT Act, 1950 (Draft Circular)',
    version: 'v0.9',
    tags: ['khatian', 'draft', 'mutation'],
    sizeBytes: 215040,
    mimeType: 'application/pdf',
    status: 'uploaded',
    verifiedForCitation: false,
    uploadedAt: Date.now() - 3600000 * 6,
    updatedAt: Date.now() - 3600000 * 6,
    history: [{ version: 'v0.9', updatedAt: Date.now() - 3600000 * 6, filename: 'draft_khatian_circular_2025.pdf' }],
  },
];

const DEFAULT_POLICIES: GovernancePolicies = {
  citationLockStrict: true,
  maxUploadSizeMb: 15,
  dataRetentionDays: 90,
  maintenanceBanner: '',
};

function emitChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STORE_EVENT));
  }
}

function subscribeStore(cb: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(STORE_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(STORE_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

let cachedPlansJson: string | null = null;
let cachedPlans: ManagedPlan[] = DEFAULT_MANAGED_PLANS;

export function getManagedPlansSnapshot(): ManagedPlan[] {
  if (typeof window === 'undefined') return DEFAULT_MANAGED_PLANS;
  try {
    const raw = localStorage.getItem(PLANS_STORAGE_KEY);
    if (raw !== cachedPlansJson) {
      cachedPlansJson = raw;
      cachedPlans = raw ? JSON.parse(raw) : DEFAULT_MANAGED_PLANS;
    }
    return cachedPlans;
  } catch {
    return DEFAULT_MANAGED_PLANS;
  }
}

export function useManagedPlans(): ManagedPlan[] {
  return useSyncExternalStore(
    subscribeStore,
    getManagedPlansSnapshot,
    () => DEFAULT_MANAGED_PLANS
  );
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (key === PLANS_STORAGE_KEY) {
      cachedPlansJson = JSON.stringify(value);
      cachedPlans = value as unknown as ManagedPlan[];
    }
    emitChange();
  } catch {
    // ignore
  }
}

export const adminApi = {
  isMockActive: USE_MOCK_ADMIN,

  // ── Plans & Pricing ──────────────────────────────────────────
  async getPlans(): Promise<ManagedPlan[]> {
    try {
      const plans = await apiRequest<ManagedPlan[]>('/api/plans');
      if (Array.isArray(plans) && plans.length > 0) {
        writeJson(PLANS_STORAGE_KEY, plans);
        return plans;
      }
      return getManagedPlansSnapshot();
    } catch {
      return getManagedPlansSnapshot();
    }
  },

  async createPlan(
    plan: Omit<ManagedPlan, 'id'> & { id?: string; messageAllowance?: number }
  ): Promise<{ plan: ManagedPlan; plans: ManagedPlan[] }> {
    const res = await apiRequest<{ plan: ManagedPlan; plans: ManagedPlan[] }>('/api/admin/plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    writeJson(PLANS_STORAGE_KEY, res.plans);
    return res;
  },

  async savePlan(
    plan: ManagedPlan,
    actorEmail: string,
    diffSummary: string
  ): Promise<{ plans: ManagedPlan[]; history: PlanChangeHistoryItem[] }> {
    const res = await apiRequest<{ plan: ManagedPlan; plans: ManagedPlan[] }>(`/api/admin/plans/${plan.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    writeJson(PLANS_STORAGE_KEY, res.plans);

    const history = readJson<PlanChangeHistoryItem[]>(HISTORY_STORAGE_KEY, []);
    const nextHistory: PlanChangeHistoryItem[] = [
      {
        id: `plan_hist_${Date.now()}`,
        planId: plan.id,
        changedBy: actorEmail,
        changedAt: Date.now(),
        summary: diffSummary,
      },
      ...history,
    ].slice(0, 30);
    writeJson(HISTORY_STORAGE_KEY, nextHistory);
    return { plans: res.plans, history: nextHistory };
  },

  async getPlanHistory(): Promise<PlanChangeHistoryItem[]> {
    return readJson<PlanChangeHistoryItem[]>(HISTORY_STORAGE_KEY, []);
  },

  async requestUserPlanChange(payload: {
    userId: string;
    userEmail: string;
    targetPlanId: ManagedPlanId;
    billingCycle: 'monthly' | 'yearly';
    paymentMethod?: 'bkash' | 'rocket' | 'bank';
    transactionId?: string;
  }): Promise<{ message: string }> {
    return serverApi.user.requestPlan(
      payload.targetPlanId,
      payload.billingCycle,
      payload.paymentMethod || 'bkash',
      payload.transactionId || ''
    );
  },

  // ── Users & Safeguards ───────────────────────────────────────
  async listUsers(): Promise<AdminManagedUser[]> {
    const serverUsers = await serverApi.admin.getUsers();
    return serverUsers.map((u) => {
      const plan: UserPlanId = u.role === 'admin' ? 'pro' : (u.plan || 'free');
      const trialStatus: TrialStatus = u.role === 'admin' ? 'approved' : (u.trialStatus || 'none');
      const messageAllowance = Number(u.messageAllowance ?? (plan === 'pro' ? 999999 : 0));
      const messagesUsed = Number(u.messagesUsed ?? 0);
      const remainingMessages = Number(u.remainingMessages ?? Math.max(0, messageAllowance - messagesUsed));
      return {
        ...u,
        name: u.name || u.username.split('@')[0],
        plan,
        trialStatus,
        messageAllowance,
        messagesUsed,
        remainingMessages,
        lastActiveAt: u.createdAt || Date.now(),
      };
    });
  },

  async createUser(input: {
    name: string;
    email: string;
    role: 'user' | 'admin';
    plan: ManagedPlanId;
    temporaryPassword: string;
  }): Promise<void> {
    if (!USE_MOCK_ADMIN) {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      return;
    }
    const res = await serverApi.auth.register({
      name: input.name.trim(),
      username: input.email.trim().toLowerCase(),
      password: input.temporaryPassword,
      acknowledgeScope: true,
    });
    const meta = readJson<Record<string, { plan?: ManagedPlanId; name?: string; role?: 'admin' | 'user' }>>(
      USER_META_STORAGE_KEY,
      {}
    );
    meta[res.user.id] = { name: input.name.trim(), plan: input.plan, role: input.role };
    writeJson(USER_META_STORAGE_KEY, meta);
  },

  async updateUserMeta(
    userId: string,
    updates: { name: string; role: 'user' | 'admin'; plan: ManagedPlanId; status: ServerAdminUser['status'] },
    currentStatus: ServerAdminUser['status']
  ): Promise<void> {
    if (updates.status !== currentStatus) {
      await serverApi.admin.updateUserStatus(userId, updates.status);
    }
    if (!USE_MOCK_ADMIN) {
      await apiRequest(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      return;
    }
    const meta = readJson<Record<string, { plan?: ManagedPlanId; name?: string; role?: 'admin' | 'user' }>>(
      USER_META_STORAGE_KEY,
      {}
    );
    meta[userId] = { name: updates.name.trim(), plan: updates.plan, role: updates.role };
    writeJson(USER_META_STORAGE_KEY, meta);
  },

  async resetUserQuota(userId: string): Promise<{ message: string }> {
    if (!USE_MOCK_ADMIN) {
      return apiRequest<{ message: string }>(`/api/admin/users/${userId}/reset-quota`, { method: 'POST' });
    }
    return { message: 'Daily quota reset (demo mock).' };
  },

  async getUserSessions(
    userId: string
  ): Promise<Array<{ id: string; createdAt: number; lastActiveAt: number; userAgent?: string }>> {
    if (!USE_MOCK_ADMIN) {
      return apiRequest(`/api/admin/users/${userId}/sessions`);
    }
    const now = Date.now();
    return [
      { id: `sess_${userId.slice(0, 6)}_1`, createdAt: now - 3600000 * 3, lastActiveAt: now - 300000, userAgent: 'Chrome on Windows' },
      { id: `sess_${userId.slice(0, 6)}_2`, createdAt: now - 86400000, lastActiveAt: now - 86400000 + 1800000, userAgent: 'Mobile Safari' },
    ];
  },

  // ── Knowledge Base (RAG Files) ───────────────────────────────
  async getKbFiles(): Promise<KbFileRecord[]> {
    if (!USE_MOCK_ADMIN) {
      return apiRequest<KbFileRecord[]>('/api/admin/kb/files');
    }
    return readJson<KbFileRecord[]>(KB_STORAGE_KEY, DEFAULT_KB_FILES);
  },

  async saveKbFiles(files: KbFileRecord[]): Promise<KbFileRecord[]> {
    writeJson(KB_STORAGE_KEY, files);
    return files;
  },

  // ── Governance Policies ──────────────────────────────────────
  async getPolicies(): Promise<GovernancePolicies> {
    if (!USE_MOCK_ADMIN) {
      return apiRequest<GovernancePolicies>('/api/admin/policies');
    }
    return readJson<GovernancePolicies>(POLICIES_STORAGE_KEY, DEFAULT_POLICIES);
  },

  async savePolicies(policies: GovernancePolicies): Promise<GovernancePolicies> {
    if (!USE_MOCK_ADMIN) {
      return apiRequest<GovernancePolicies>('/api/admin/policies', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policies),
      });
    }
    writeJson(POLICIES_STORAGE_KEY, policies);
    return policies;
  },
};
