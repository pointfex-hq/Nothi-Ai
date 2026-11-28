import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MANAGED_PLANS,
  validateManagedPlan,
  canRemoveOrDemoteAdmin,
  validateKbUploadFile,
} from '@/lib/admin-api';
import { isExpectedSilentError } from '@/components/ui/ToastProvider';

describe('Admin Governance & Safeguard Rules', () => {
  it('validates BDT plan prices and yearly cap (<= 12x monthly)', () => {
    const valid = DEFAULT_MANAGED_PLANS[1];
    expect(validateManagedPlan(valid)).toEqual([]);

    const negative = { ...valid, priceMonthlyBdt: -100 };
    expect(validateManagedPlan(negative).some((e) => e.field === 'priceMonthlyBdt')).toBe(true);

    const fractional = { ...valid, priceYearlyBdt: 14400.5 };
    expect(validateManagedPlan(fractional).some((e) => e.field === 'priceYearlyBdt')).toBe(true);

    const tooHighYearly = { ...valid, priceMonthlyBdt: 1000, priceYearlyBdt: 15000 };
    expect(validateManagedPlan(tooHighYearly).some((e) => e.field === 'priceYearlyBdt')).toBe(true);
  });

  it('prevents admin from deleting or demoting themselves or the last active admin', () => {
    const users = [
      { id: 'admin-1', role: 'admin' as const, status: 'active' as const },
      { id: 'user-1', role: 'user' as const, status: 'active' as const },
    ];

    expect(canRemoveOrDemoteAdmin(users, 'admin-1', 'admin-1', 'delete').allowed).toBe(false);
    expect(canRemoveOrDemoteAdmin(users, 'admin-1', 'admin-1', 'demote').allowed).toBe(false);
    expect(canRemoveOrDemoteAdmin(users, 'other-admin', 'admin-1', 'delete').allowed).toBe(false);
    expect(canRemoveOrDemoteAdmin(users, 'admin-1', 'user-1', 'delete').allowed).toBe(true);

    const twoAdmins = [
      ...users,
      { id: 'admin-2', role: 'admin' as const, status: 'active' as const },
    ];
    expect(canRemoveOrDemoteAdmin(twoAdmins, 'admin-1', 'admin-2', 'demote').allowed).toBe(true);
  });

  it('validates KB upload file extensions and 15 MB size limit', () => {
    expect(validateKbUploadFile({ name: 'statute.pdf', size: 1024 })).toBeNull();
    expect(validateKbUploadFile({ name: 'notes.md', size: 500 })).toBeNull();
    expect(validateKbUploadFile({ name: 'malware.exe', size: 1024 })).not.toBeNull();
    expect(validateKbUploadFile({ name: 'empty.txt', size: 0 })).not.toBeNull();
    expect(validateKbUploadFile({ name: 'huge.pdf', size: 16 * 1024 * 1024 })).not.toBeNull();
  });

  it('suppresses expected AbortError/cancelled stream errors in toast helper', () => {
    expect(isExpectedSilentError(new DOMException('Aborted', 'AbortError'))).toBe(true);
    expect(isExpectedSilentError(new Error('Stream cancelled'))).toBe(true);
    expect(isExpectedSilentError(new Error('Database error'))).toBe(false);
  });
});
