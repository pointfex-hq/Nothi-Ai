'use client';

import { useEffect, useState, FormEvent } from 'react';
import { serverApi, ServerUsageLimits } from '@/lib/api';
import { adminApi, GovernancePolicies } from '@/lib/admin-api';
import { FormField, ConfirmDialog } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminPoliciesPage() {
  const { showToast } = useToast();
  const [limits, setLimits] = useState<ServerUsageLimits>({
    questionsPerMinute: 5,
    questionsPerDay: 10,
    maxOutputTokens: 500,
    dailyTokenBudget: 50000,
  });
  const [policies, setPolicies] = useState<GovernancePolicies>({
    citationLockStrict: true,
    maxUploadSizeMb: 15,
    dataRetentionDays: 90,
    maintenanceBanner: '',
  });
  const [savingLimits, setSavingLimits] = useState(false);
  const [savingPolicies, setSavingPolicies] = useState(false);
  const [confirmSaveKind, setConfirmSaveKind] = useState<'limits' | 'policies' | null>(null);

  useEffect(() => {
    serverApi.admin.getUsageLimits().then(setLimits).catch(() => {});
    adminApi.getPolicies().then(setPolicies).catch(() => {});
  }, []);

  const handleSaveLimits = (e: FormEvent) => {
    e.preventDefault();
    setConfirmSaveKind('limits');
  };

  const executeSaveLimits = async () => {
    setSavingLimits(true);
    try {
      const updated = await serverApi.admin.saveUsageLimits(limits);
      setLimits(updated);
      showToast({ type: 'success', key: 'limits-saved', message: 'Backend rate limits saved.' });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'limits-err',
        message: err instanceof Error ? err.message : 'Failed to save rate limits.',
      });
    } finally {
      setSavingLimits(false);
      setConfirmSaveKind(null);
    }
  };

  const handleSavePolicies = (e: FormEvent) => {
    e.preventDefault();
    setConfirmSaveKind('policies');
  };

  const executeSavePolicies = async () => {
    setSavingPolicies(true);
    try {
      const updated = await adminApi.savePolicies(policies);
      setPolicies(updated);
      showToast({ type: 'success', key: 'policies-saved', message: 'Governance policies updated.' });
    } finally {
      setSavingPolicies(false);
      setConfirmSaveKind(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Policies & Rate Limits</h1>
        <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
          Configure live backend quota caps and workspace governance policies.
        </p>
      </div>

      {/* Live Backend Rate Limits */}
      <form onSubmit={handleSaveLimits} className="p-6 rounded-xl border border-border bg-paper-light space-y-5">
        <div className="border-b border-border pb-3">
          <h2 className="font-heading text-lg font-bold text-ink">Global Rate Limits (Live Backend)</h2>
          <p className="text-xs font-sans text-ink-muted">Synced via PUT /api/admin/usage-limits.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Questions per minute" htmlFor="pol-qpm">
            <input
              id="pol-qpm"
              type="number"
              min={1}
              max={120}
              value={limits.questionsPerMinute ?? 0}
              onChange={(e) => setLimits({ ...limits, questionsPerMinute: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
            />
          </FormField>
          <FormField label="Questions per UTC day" htmlFor="pol-qpd">
            <input
              id="pol-qpd"
              type="number"
              min={1}
              max={1000}
              value={limits.questionsPerDay ?? 0}
              onChange={(e) => setLimits({ ...limits, questionsPerDay: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
            />
          </FormField>
          <FormField label="Max output tokens" htmlFor="pol-mot">
            <input
              id="pol-mot"
              type="number"
              min={100}
              max={4096}
              step={50}
              value={limits.maxOutputTokens}
              onChange={(e) => setLimits({ ...limits, maxOutputTokens: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
            />
          </FormField>
          <FormField label="Daily token budget" htmlFor="pol-dtb">
            <input
              id="pol-dtb"
              type="number"
              min={1000}
              max={1000000}
              step={5000}
              value={limits.dailyTokenBudget}
              onChange={(e) => setLimits({ ...limits, dailyTokenBudget: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
            />
          </FormField>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingLimits}
            className="px-5 py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-sans font-semibold cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            {savingLimits ? 'Saving...' : 'Save Rate Limits'}
          </button>
        </div>
      </form>

      {/* Mocked Policies (Upload, Retention, Maintenance, Citation-lock display) */}
      <form onSubmit={handleSavePolicies} className="p-6 rounded-xl border border-border bg-paper-light space-y-5">
        <div className="space-y-2 border-b border-border pb-3">
          <h2 className="font-heading text-lg font-bold text-ink">Corpus & Retention Policies</h2>
          {adminApi.isMockActive ? null : null}
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-paper flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-sans font-semibold text-ink">Citation-Lock Strictness</p>
            <p className="text-xs font-sans text-ink-muted">
              Enforced deterministically: unverified citation IDs are always stripped.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded text-xs font-sans font-semibold bg-green-deep/10 text-green-deep">
            Enforced
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Max upload size (MB)" htmlFor="pol-upload">
            <input
              id="pol-upload"
              type="number"
              min={1}
              max={50}
              value={policies.maxUploadSizeMb}
              onChange={(e) => setPolicies({ ...policies, maxUploadSizeMb: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
            />
          </FormField>
          <FormField label="Data retention (days)" htmlFor="pol-ret">
            <input
              id="pol-ret"
              type="number"
              min={7}
              max={365}
              value={policies.dataRetentionDays}
              onChange={(e) => setPolicies({ ...policies, dataRetentionDays: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
            />
          </FormField>
        </div>

        <FormField label="Maintenance banner message (optional)" htmlFor="pol-banner">
          <input
            id="pol-banner"
            type="text"
            value={policies.maintenanceBanner}
            onChange={(e) => setPolicies({ ...policies, maintenanceBanner: e.target.value })}
            placeholder="Leave empty for normal operation"
            className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-sans text-ink"
          />
        </FormField>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPolicies}
            className="px-5 py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-sans font-semibold cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            {savingPolicies ? 'Saving...' : 'Save Policies'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={!!confirmSaveKind}
        title={confirmSaveKind === 'limits' ? 'Save Rate Limits?' : 'Save Governance Policies?'}
        description={
          confirmSaveKind === 'limits'
            ? 'Are you sure you want to update the system rate limits for all users?'
            : 'Are you sure you want to update workspace governance policies?'
        }
        confirmLabel="Yes, Save Changes"
        loading={savingLimits || savingPolicies}
        onConfirm={() => {
          if (confirmSaveKind === 'limits') void executeSaveLimits();
          else void executeSavePolicies();
        }}
        onCancel={() => setConfirmSaveKind(null)}
      />
    </div>
  );
}
