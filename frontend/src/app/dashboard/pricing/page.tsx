'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { serverApi } from '@/lib/api';
import { adminApi, ManagedPlan, ManagedPlanId, useManagedPlans } from '@/lib/admin-api';
import { getUserPlan } from '@/lib/workspacePrefs';
import { ConfirmDialog, DemoBanner, StatCard } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

export default function UserPricingPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const plans = useManagedPlans();
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [quota, setQuota] = useState<{
    questionsUsed: number;
    questionsLimit: number;
    tokensUsed: number;
    tokensLimit: number;
    questionsPerMinute: number;
  } | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<ManagedPlan | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    serverApi.chats
      .getQuota()
      .then((q) => setQuota(q))
      .catch(() => {});
  }, []);

  const currentPlanId: ManagedPlanId =
    user?.plan === 'pro' ? 'pro' : getUserPlan(user?.id, 'basic') === 'pro' ? 'pro' : 'basic';
  const currentPlan = plans.find((p) => p.id === currentPlanId) || plans[0];

  const handleConfirmPlanChange = async () => {
    if (!confirmPlan || !user) return;
    setSubmitting(true);
    try {
      const res = await adminApi.requestUserPlanChange({
        userId: user.id,
        userEmail: user.email,
        targetPlanId: confirmPlan.id,
        billingCycle: billing,
      });
      showToast({
        type: 'success',
        key: `plan-req-${confirmPlan.id}`,
        message: res.message || 'Your request has been sent to the admin',
      });
      setConfirmPlan(null);
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'plan-req-err',
        message: err instanceof Error ? err.message : 'Could not send plan request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (user?.role === 'admin') {
    return (
      <div className="p-6 rounded-xl border border-border bg-paper-light space-y-2">
        <h1 className="font-heading text-xl font-bold text-ink">Plan Management</h1>
        <p className="text-sm font-sans text-ink-muted">
          Administrator accounts do not use user plan upgrades. Use Admin → Control & Governance → Plans & Pricing to manage tiers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-green-deep">Plans & Usage</h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
            Review your current plan, daily usage limits, and request plan changes.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-border bg-paper-light p-1 text-xs font-sans">
          <button
            type="button"
            onClick={() => setBilling('monthly')}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              billing === 'monthly' ? 'bg-green-deep text-paper font-semibold' : 'text-ink-muted'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBilling('yearly')}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              billing === 'yearly' ? 'bg-green-deep text-paper font-semibold' : 'text-ink-muted'
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      {adminApi.isMockActive && <DemoBanner message="Plan change requests use the local mock adapter until /api/user/plan-request is deployed." />}

      {/* Current Usage vs Limits */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Current Plan" value={currentPlan?.name || 'Basic'} hint="Active workspace tier" />
        <StatCard
          label="Daily Questions"
          value={quota ? `${quota.questionsUsed} / ${quota.questionsLimit}` : '—'}
          hint={quota ? `Rate limit: ${quota.questionsPerMinute}/min` : undefined}
        />
        <StatCard
          label="Daily Tokens"
          value={quota ? quota.tokensUsed.toLocaleString() : '—'}
          hint={quota ? `Limit: ${quota.tokensLimit.toLocaleString()}` : undefined}
        />
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans
          .filter((p) => p.active)
          .map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const price = billing === 'yearly' ? plan.priceYearlyBdt : plan.priceMonthlyBdt;
            const currentPrice = billing === 'yearly' ? currentPlan.priceYearlyBdt : currentPlan.priceMonthlyBdt;
            const isUpgrade = price > currentPrice;

            return (
              <div
                key={plan.id}
                className={`p-5 rounded-xl border flex flex-col justify-between space-y-5 ${
                  isCurrent
                    ? 'border-green-deep bg-green-deep/5'
                    : 'border-border bg-paper-light'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-heading text-xl font-bold text-ink">{plan.name}</h2>
                    {plan.recommended && (
                      <span className="px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-brass/20 text-ink">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-sans text-ink-muted">{plan.tagline}</p>

                  <div className="pt-2 border-t border-border">
                    <span className="font-heading text-2xl font-bold text-ink">৳{price.toLocaleString()}</span>
                    <span className="text-xs font-sans text-ink-muted"> / {billing === 'yearly' ? 'year' : 'month'}</span>
                  </div>

                  <ul className="space-y-1.5 text-xs font-sans text-ink-muted pt-1">
                    {plan.features.map((f, i) => (
                      <li key={i}>• {f}</li>
                    ))}
                  </ul>
                </div>

                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 px-4 rounded-lg border border-green-deep text-green-deep text-xs font-sans font-semibold opacity-80 min-h-[44px]"
                  >
                    Current plan
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmPlan(plan)}
                    className="w-full py-2.5 px-4 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer min-h-[44px]"
                  >
                    {isUpgrade ? 'Upgrade' : 'Downgrade'}
                  </button>
                )}
              </div>
            );
          })}
      </div>

      {/* Plan Change Confirmation Modal */}
      <ConfirmDialog
        open={!!confirmPlan}
        title={confirmPlan ? `Confirm change to ${confirmPlan.name}` : 'Confirm plan change'}
        description={
          confirmPlan && (
            <div className="space-y-2">
              <p>
                Request changing from <strong className="text-ink">{currentPlan.name}</strong> to{' '}
                <strong className="text-ink">{confirmPlan.name}</strong> ({billing}).
              </p>
              <p className="font-mono text-xs text-ink">
                Price difference:{' '}
                {(() => {
                  const targetPrice = billing === 'yearly' ? confirmPlan.priceYearlyBdt : confirmPlan.priceMonthlyBdt;
                  const currPrice = billing === 'yearly' ? currentPlan.priceYearlyBdt : currentPlan.priceMonthlyBdt;
                  const diff = targetPrice - currPrice;
                  return `${diff >= 0 ? '+' : ''}${diff.toLocaleString()} BDT/${billing === 'yearly' ? 'year' : 'month'}`;
                })()}
              </p>
            </div>
          )
        }
        confirmLabel="Send Request"
        loading={submitting}
        onConfirm={handleConfirmPlanChange}
        onCancel={() => setConfirmPlan(null)}
      />
    </div>
  );
}
