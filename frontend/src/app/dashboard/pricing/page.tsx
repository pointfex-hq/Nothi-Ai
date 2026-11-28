'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { adminApi, ManagedPlan, ManagedPlanId, useManagedPlans } from '@/lib/admin-api';
import { ConfirmDialog, StatCard } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

export default function UserPricingPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const plans = useManagedPlans();
  const [confirmPlan, setConfirmPlan] = useState<ManagedPlan | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'rocket' | 'bank'>('bkash');
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const currentPlanId: ManagedPlanId =
    user?.plan === 'pro' ? 'pro' : user?.plan === 'plus' ? 'plus' : 'basic';
  const currentPlan = plans.find((p) => p.id === currentPlanId) || plans[0];
  const displayPlanName =
    user?.plan === 'free'
      ? user.trialStatus === 'approved'
        ? 'Trial'
        : 'Free'
      : currentPlan?.name || 'Basic';

  const handleConfirmPlanChange = async () => {
    if (!confirmPlan || !user) return;
    const txId = transactionId.trim();
    if (txId.length < 6) {
      showToast({
        type: 'error',
        key: 'plan-tx-err',
        message: 'Enter a valid Transaction ID (at least 6 characters).',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminApi.requestUserPlanChange({
        userId: user.id,
        userEmail: user.email,
        targetPlanId: confirmPlan.id,
        billingCycle: 'monthly',
        paymentMethod,
        transactionId: txId,
      });
      showToast({
        type: 'success',
        key: `plan-req-${confirmPlan.id}`,
        message: res.message || 'Your request has been sent to the admin',
      });
      setTransactionId('');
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
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-green-deep">Plans &amp; Pricing</h1>
        <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
          Review your current plan, remaining message allowance, and monthly plans.
        </p>
      </div>

      {/* Current Plan & Message Allowance */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Current Plan"
          value={displayPlanName}
          hint="Active workspace tier"
        />
        <StatCard
          label="Message Allowance"
          value={user?.plan === 'pro' ? 'Unlimited' : `${user?.remainingMessages ?? 0} / ${user?.messageAllowance ?? 0}`}
          hint={user?.plan === 'pro' ? 'No message cap' : 'Remaining messages'}
        />
        <StatCard
          label="Access Status"
          value={
            user?.plan === 'pro' || user?.trialStatus === 'approved'
              ? 'Active'
              : user?.trialStatus === 'pending'
              ? 'Trial Pending'
              : 'View-Only (Free)'
          }
          hint="Free trial includes up to 5 messages"
        />
      </div>

      {/* Monthly Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans
          .filter((p) => p.active)
          .map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const price = plan.priceMonthlyBdt;
            const currentPrice = currentPlan.priceMonthlyBdt;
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
                    <span className="text-xs font-sans text-ink-muted"> / month</span>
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
            <div className="space-y-3">
              <p>
                Request changing from <strong className="text-ink">{currentPlan.name}</strong> to{' '}
                <strong className="text-ink">{confirmPlan.name}</strong> (monthly).
              </p>
              <p className="font-mono text-xs text-ink">
                Monthly price: ৳{confirmPlan.priceMonthlyBdt.toLocaleString()} / month
              </p>
              <div className="space-y-1.5 pt-1">
                <label htmlFor="plan-payment-method" className="block text-xs font-sans font-semibold text-ink">
                  Payment Channel
                </label>
                <select
                  id="plan-payment-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'bkash' | 'rocket' | 'bank')}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-paper-light text-xs font-sans text-ink min-h-[40px]"
                >
                  <option value="bkash">bKash</option>
                  <option value="rocket">Rocket</option>
                  <option value="bank">Bank / Mobile Transfer</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="plan-tx-id" className="block text-xs font-sans font-semibold text-ink">
                  Transaction ID <span className="text-ink-muted font-normal">(required)</span>
                </label>
                <input
                  id="plan-tx-id"
                  type="text"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g., TRX9A8B7C6D"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-paper-light text-xs font-mono text-ink min-h-[40px]"
                />
              </div>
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
