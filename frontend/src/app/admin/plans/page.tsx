'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import {
  adminApi,
  ManagedPlan,
  PlanChangeHistoryItem,
  validateManagedPlan,
} from '@/lib/admin-api';
import { ConfirmDialog, DemoBanner, EmptyState } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

export default function AdminPlansPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [plans, setPlans] = useState<ManagedPlan[]>([]);
  const [drafts, setDrafts] = useState<ManagedPlan[]>([]);
  const [history, setHistory] = useState<PlanChangeHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newFeatureText, setNewFeatureText] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all([adminApi.getPlans(), adminApi.getPlanHistory()])
      .then(([p, h]) => {
        if (!active) return;
        setPlans(p);
        setDrafts(JSON.parse(JSON.stringify(p)));
        setHistory(h);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (idx: number, updater: (p: ManagedPlan) => ManagedPlan) => {
    setDrafts((prev) => prev.map((p, i) => (i === idx ? updater(p) : p)));
  };

  const adjustPricePercent = (idx: number, pct: number) => {
    updateDraft(idx, (p) => {
      const nextMonthly = Math.max(0, Math.round(p.priceMonthlyBdt * (1 + pct / 100)));
      const nextYearly = Math.min(nextMonthly * 12, Math.max(0, Math.round(p.priceYearlyBdt * (1 + pct / 100))));
      return { ...p, priceMonthlyBdt: nextMonthly, priceYearlyBdt: nextYearly };
    });
  };

  const dirtyPlans = drafts.filter((d, idx) => JSON.stringify(d) !== JSON.stringify(plans[idx]));
  const allErrors = drafts.flatMap((d) => validateManagedPlan(d).map((e) => `${d.name}: ${e.message}`));

  const buildDiffLines = (): string[] => {
    const lines: string[] = [];
    drafts.forEach((d, idx) => {
      const orig = plans[idx];
      if (!orig) return;
      if (d.priceMonthlyBdt !== orig.priceMonthlyBdt) {
        lines.push(`${d.name}: ${orig.priceMonthlyBdt.toLocaleString()} -> ${d.priceMonthlyBdt.toLocaleString()} BDT/month`);
      }
      if (d.priceYearlyBdt !== orig.priceYearlyBdt) {
        lines.push(`${d.name}: ${orig.priceYearlyBdt.toLocaleString()} -> ${d.priceYearlyBdt.toLocaleString()} BDT/year`);
      }
      if (d.limits.dailyChatQuestions !== orig.limits.dailyChatQuestions) {
        lines.push(`${d.name}: ${orig.limits.dailyChatQuestions} -> ${d.limits.dailyChatQuestions} daily questions`);
      }
      if (d.active !== orig.active) {
        lines.push(`${d.name}: ${orig.active ? 'Active' : 'Inactive'} -> ${d.active ? 'Active' : 'Inactive'}`);
      }
      if (lines.length === 0 && JSON.stringify(d) !== JSON.stringify(orig)) {
        lines.push(`${d.name}: metadata, limits, or features updated`);
      }
    });
    return lines;
  };

  const handleConfirmSave = async () => {
    setSaving(true);
    try {
      let latestPlans = plans;
      let latestHistory = history;
      for (const d of dirtyPlans) {
        const summary = buildDiffLines().join('; ') || `Updated ${d.name}`;
        const res = await adminApi.savePlan(d, user?.email || 'admin', summary);
        latestPlans = res.plans;
        latestHistory = res.history;
      }
      setPlans(latestPlans);
      setDrafts(JSON.parse(JSON.stringify(latestPlans)));
      setHistory(latestHistory);
      setConfirmOpen(false);
      showToast({
        type: 'success',
        key: 'plans-saved',
        message: 'Plans updated across landing page, /pricing, and user plan view.',
      });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'plans-save-err',
        message: err instanceof Error ? err.message : 'Failed to save plan updates.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Plans & Pricing</h1>
        <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
          Single source of truth for Basic, Plus, and Pro tiers across the landing page, /pricing, and user plan page.
        </p>
      </div>

      {adminApi.isMockActive && <DemoBanner />}

      {allErrors.length > 0 && (
        <div role="alert" className="p-3 rounded-lg border border-vermillion/40 bg-vermillion/10 text-xs font-sans text-vermillion space-y-1">
          {allErrors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 rounded-xl border border-border bg-paper-light animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {drafts.map((plan, idx) => (
            <div key={plan.id} className="p-5 rounded-xl border border-border bg-paper-light space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                  <input
                    type="text"
                    aria-label={`${plan.id} plan name`}
                    value={plan.name}
                    onChange={(e) => updateDraft(idx, (p) => ({ ...p, name: e.target.value }))}
                    className="font-heading text-lg font-bold text-ink bg-transparent border-b border-transparent focus:border-brass w-32"
                  />
                  <div className="flex items-center gap-2 text-xs font-sans">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={plan.recommended}
                        onChange={(e) => updateDraft(idx, (p) => ({ ...p, recommended: e.target.checked }))}
                      />
                      <span>Recommended</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={plan.active}
                        onChange={(e) => updateDraft(idx, (p) => ({ ...p, active: e.target.checked }))}
                      />
                      <span>Active</span>
                    </label>
                  </div>
                </div>

                {/* Prices + +/-10% Quick Adjust */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-sans font-medium text-ink-muted mb-1">Monthly (BDT)</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={plan.priceMonthlyBdt}
                      onChange={(e) => updateDraft(idx, (p) => ({ ...p, priceMonthlyBdt: Math.trunc(Number(e.target.value) || 0) }))}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-sans font-medium text-ink-muted mb-1">Yearly (BDT)</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={plan.priceYearlyBdt}
                      onChange={(e) => updateDraft(idx, (p) => ({ ...p, priceYearlyBdt: Math.trunc(Number(e.target.value) || 0) }))}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-paper text-sm font-mono text-ink"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustPricePercent(idx, -10)}
                    className="px-2.5 py-1 rounded border border-border text-xs font-mono hover:bg-paper-dark cursor-pointer"
                  >
                    -10%
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustPricePercent(idx, 10)}
                    className="px-2.5 py-1 rounded border border-border text-xs font-mono hover:bg-paper-dark cursor-pointer"
                  >
                    +10%
                  </button>
                </div>

                {/* Limits */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-ink-muted mb-0.5">Audits / mo (-1 = unlim)</label>
                    <input
                      type="number"
                      value={plan.limits.auditsPerMonth}
                      onChange={(e) =>
                        updateDraft(idx, (p) => ({
                          ...p,
                          limits: { ...p.limits, auditsPerMonth: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-paper font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted mb-0.5">Daily Questions</label>
                    <input
                      type="number"
                      min={1}
                      value={plan.limits.dailyChatQuestions}
                      onChange={(e) =>
                        updateDraft(idx, (p) => ({
                          ...p,
                          limits: { ...p.limits, dailyChatQuestions: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-paper font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted mb-0.5">Token Budget</label>
                    <input
                      type="number"
                      min={1000}
                      step={5000}
                      value={plan.limits.dailyTokenBudget}
                      onChange={(e) =>
                        updateDraft(idx, (p) => ({
                          ...p,
                          limits: { ...p.limits, dailyTokenBudget: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-paper font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted mb-0.5">Rate / min</label>
                    <input
                      type="number"
                      min={1}
                      value={plan.limits.rateLimitPerMinute}
                      onChange={(e) =>
                        updateDraft(idx, (p) => ({
                          ...p,
                          limits: { ...p.limits, rateLimitPerMinute: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-paper font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted mb-0.5">Seats</label>
                    <input
                      type="number"
                      min={1}
                      value={plan.limits.seats}
                      onChange={(e) =>
                        updateDraft(idx, (p) => ({
                          ...p,
                          limits: { ...p.limits, seats: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-paper font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-ink-muted mb-0.5">Docs / Bundle</label>
                    <input
                      type="number"
                      min={1}
                      value={plan.limits.docsPerBundle}
                      onChange={(e) =>
                        updateDraft(idx, (p) => ({
                          ...p,
                          limits: { ...p.limits, docsPerBundle: Number(e.target.value) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded border border-border bg-paper font-mono"
                    />
                  </div>
                </div>

                {/* Features List (Add / Remove / Reorder) */}
                <div className="space-y-2 pt-2 border-t border-border">
                  <span className="block text-xs font-sans font-semibold text-ink">Features</span>
                  <div className="space-y-1.5">
                    {plan.features.map((feat, fIdx) => (
                      <div key={fIdx} className="flex items-center gap-1.5 text-xs">
                        <span className="flex-1 truncate text-ink" title={feat}>{feat}</span>
                        <button
                          type="button"
                          disabled={fIdx === 0}
                          onClick={() =>
                            updateDraft(idx, (p) => {
                              const next = [...p.features];
                              [next[fIdx - 1], next[fIdx]] = [next[fIdx], next[fIdx - 1]];
                              return { ...p, features: next };
                            })
                          }
                          className="px-1.5 py-0.5 border border-border rounded disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(idx, (p) => ({
                              ...p,
                              features: p.features.filter((_, i) => i !== fIdx),
                            }))
                          }
                          className="px-1.5 py-0.5 text-vermillion hover:underline cursor-pointer"
                          title="Remove feature"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newFeatureText[plan.id] || ''}
                      onChange={(e) => setNewFeatureText((prev) => ({ ...prev, [plan.id]: e.target.value }))}
                      placeholder="Add feature..."
                      className="flex-1 px-2.5 py-1.5 rounded border border-border bg-paper text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const text = (newFeatureText[plan.id] || '').trim();
                        if (!text) return;
                        updateDraft(idx, (p) => ({ ...p, features: [...p.features, text] }));
                        setNewFeatureText((prev) => ({ ...prev, [plan.id]: '' }));
                      }}
                      className="px-3 py-1.5 rounded bg-paper-dark border border-border text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Change History */}
      <section className="p-5 rounded-xl border border-border bg-paper-light space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">Price & Plan Change History</h2>
        {history.length === 0 ? (
          <EmptyState title="No plan edits recorded yet" description="Saved changes to Basic, Plus, or Pro tiers will appear here." />
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div key={item.id} className="p-3 rounded-lg border border-border/70 bg-paper flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-ink">{item.changedBy}</span>
                  <span className="text-ink-muted"> • {item.summary}</span>
                </div>
                <span className="font-mono text-[11px] text-ink-muted shrink-0">
                  {new Date(item.changedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sticky Unsaved Changes Bar */}
      {dirtyPlans.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-5 py-3 rounded-xl bg-[#181c20] text-[#f5f0e8] shadow-2xl border border-[#c9a66b]/50 flex items-center gap-4">
          <span className="text-xs font-sans font-medium">
            {dirtyPlans.length} plan{dirtyPlans.length > 1 ? 's' : ''} modified
          </span>
          <button
            type="button"
            onClick={() => setDrafts(JSON.parse(JSON.stringify(plans)))}
            className="px-3 py-1.5 rounded-lg border border-[#3a424a] text-xs font-sans hover:bg-[#252b31] cursor-pointer"
          >
            Discard
          </button>
          <button
            type="button"
            disabled={allErrors.length > 0}
            onClick={() => setConfirmOpen(true)}
            className="px-4 py-1.5 rounded-lg bg-[#c9a66b] text-[#181c20] text-xs font-sans font-bold cursor-pointer disabled:opacity-40"
          >
            Save changes
          </button>
        </div>
      )}

      {/* Diff Preview & Confirm Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Plan & Pricing Changes"
        description={
          <div className="space-y-2">
            <p>These changes will immediately apply across the landing page, /pricing, and user plan page:</p>
            <ul className="list-disc pl-5 space-y-1 font-mono text-xs text-ink">
              {buildDiffLines().map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        }
        confirmLabel="Publish Changes"
        loading={saving}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
