'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { serverApi, ServerChatSummary } from '@/lib/api';
import { StatCard, ConfirmDialog } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

const PLAN_DETAILS: Record<string, { label: string; features: string[] }> = {
  free: {
    label: 'Free',
    features: ['View-only access to past chat history', 'Free trial request eligible', 'Bangladesh statutory citation index'],
  },
  trial: {
    label: 'Trial',
    features: ['Approved trial message allowance', 'Document & Legal Search chat modes', 'Document Scanning (PDF & photo)'],
  },
  basic: {
    label: 'Basic',
    features: ['50 monthly messages (or admin-set allowance)', 'Document & Legal Search chat modes', 'Document Scanning (PDF & photo)'],
  },
  plus: {
    label: 'Plus',
    features: ['250 monthly messages (or admin-set allowance)', 'Priority Property Law Database lookup', 'Full Document Scanning workspace'],
  },
  pro: {
    label: 'Pro',
    features: ['Unlimited chamber messaging', 'Full statutory citation & document audit access', 'Priority workspace support'],
  },
};

export default function UserDashboardPage() {
  const { user, requestTrial } = useAuth();
  const { showToast } = useToast();
  const [chats, setChats] = useState<ServerChatSummary[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [trialReason, setTrialReason] = useState('');
  const [requestingTrial, setRequestingTrial] = useState(false);
  const [trialConfirmOpen, setTrialConfirmOpen] = useState(false);

  useEffect(() => {
    let active = true;
    serverApi.chats
      .list()
      .then((list) => {
        if (active) setChats(list.slice(0, 6));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingChats(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const isUnlimited = user.role === 'admin' || user.plan === 'pro';
  const activeTierKey =
    user.role === 'admin'
      ? 'pro'
      : user.plan !== 'free'
      ? user.plan
      : user.trialStatus === 'approved'
      ? 'trial'
      : 'free';
  const planInfo = PLAN_DETAILS[activeTierKey] || PLAN_DETAILS.free;

  const trialLabel =
    isUnlimited
      ? 'Active (Full Access)'
      : user.trialStatus === 'approved'
      ? 'Approved'
      : user.trialStatus === 'pending'
      ? 'Pending Admin Approval'
      : user.trialStatus === 'rejected'
      ? 'Rejected (Can Re-request)'
      : 'Not Requested';

  const handleRequestTrial = async () => {
    const trimmed = trialReason.trim();
    if (trimmed.length < 10) {
      showToast({
        type: 'error',
        key: 'dashboard-trial-val',
        message: 'Please enter a reason of at least 10 characters.',
      });
      return;
    }
    setRequestingTrial(true);
    try {
      const res = await requestTrial(trimmed);
      setTrialReason('');
      showToast({
        type: 'success',
        key: 'dashboard-trial-req',
        message: res.message || 'Free trial request submitted.',
      });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'dashboard-trial-err',
        message: err instanceof Error ? err.message : 'Could not request free trial.',
      });
    } finally {
      setRequestingTrial(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-green-deep">
            Welcome, {user.name}
          </h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
            Review your active plan, message quota, trial status, and recent legal research sessions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-paper-light border border-border text-xs font-mono text-ink-muted">
            Nothi AI v1.2.0
          </span>
          <Link
            href="/chat"
            className="px-4 py-2 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold min-h-[40px] inline-flex items-center"
          >
            Open Chat →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Current Plan"
          value={planInfo.label}
          hint={user.role === 'admin' ? 'Administrator access' : 'Active workspace tier'}
        />
        <StatCard
          label="Remaining Messages"
          value={isUnlimited ? 'Unlimited' : `${user.remainingMessages} / ${user.messageAllowance}`}
          hint={isUnlimited ? 'No message cap' : `${user.messagesUsed} used`}
        />
        <StatCard
          label="Trial Status"
          value={trialLabel}
          hint={user.trialRequestedAt ? `Requested ${new Date(user.trialRequestedAt).toLocaleDateString()}` : undefined}
        />
      </div>

      {!isUnlimited && user.trialStatus === 'pending' && (
        <div className="p-5 rounded-xl border border-brass/50 bg-brass/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-bold text-ink">Free Trial Request — Pending Approval</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-brass/20 text-ink text-xs font-semibold">Pending</span>
          </div>
          <p className="text-xs sm:text-sm font-sans text-ink-muted">
            An administrator is reviewing your free trial request. You can browse past chat sessions in view-only mode.
          </p>
          {user.trialReason && (
            <div className="p-3 rounded-lg bg-paper border border-border text-xs font-sans">
              <span className="font-semibold text-ink">Your submitted reason: </span>
              <span className="text-ink-muted">{user.trialReason}</span>
            </div>
          )}
        </div>
      )}

      {!isUnlimited && (user.trialStatus === 'none' || user.trialStatus === 'rejected') && user.remainingMessages <= 0 && (
        <div className="p-5 rounded-xl border border-brass/50 bg-brass/10 space-y-3">
          <div className="space-y-1">
            <h2 className="font-heading text-lg font-bold text-ink">Request a Free Trial</h2>
            <p className="text-xs sm:text-sm font-sans text-ink-muted">
              Your account is currently in view-only mode for chat. Provide a brief reason below so an administrator can review and grant message credits.
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="dash-trial-reason" className="block text-xs font-sans font-semibold text-ink">
              Reason for Free Trial <span className="text-ink-muted font-normal">(min 10 characters)</span>
            </label>
            <textarea
              id="dash-trial-reason"
              rows={2}
              maxLength={500}
              value={trialReason}
              onChange={(e) => setTrialReason(e.target.value)}
              placeholder="e.g., Evaluating Nothi AI for property deed vetting and statutory citations..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm font-sans text-ink placeholder:text-ink-muted/70"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-ink-muted">{trialReason.trim().length}/500</span>
              <button
                type="button"
                disabled={requestingTrial || trialReason.trim().length < 10}
                onClick={() => setTrialConfirmOpen(true)}
                className="px-4 py-2.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-50 shrink-0 min-h-[44px]"
              >
                {requestingTrial ? 'Submitting...' : 'Submit Trial Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl border border-border bg-paper-light space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="font-heading text-lg font-bold text-ink">Active Plan Features</h2>
            <Link href="/dashboard/pricing" className="text-xs font-sans font-semibold text-green-deep hover:underline">
              View Plans →
            </Link>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm font-sans text-ink-muted">
            {planInfo.features.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <span className="text-green-deep font-bold">✓</span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="p-5 rounded-xl border border-border bg-paper-light space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="font-heading text-lg font-bold text-ink">Recent Chat Sessions</h2>
            <Link href="/chat" className="text-xs font-sans font-semibold text-green-deep hover:underline">
              All Chats →
            </Link>
          </div>
          {loadingChats ? (
            <p className="text-xs font-sans text-ink-muted py-4">Loading recent sessions...</p>
          ) : chats.length === 0 ? (
            <p className="text-xs font-sans text-ink-muted py-4">
              No chat sessions yet. Open Chat to browse or start a session once approved.
            </p>
          ) : (
            <ul className="divide-y divide-border/60">
              {chats.map((chat) => (
                <li key={chat.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-sans font-medium text-ink truncate">{chat.title || 'New chat'}</p>
                    <p className="text-[11px] font-mono text-ink-muted">
                      Updated {new Date(chat.updatedAt).toLocaleString()}
                    </p>
                  </div>
                  <Link
                    href={`/chat?chatId=${encodeURIComponent(chat.id)}`}
                    className="px-3 py-1.5 rounded-lg border border-border bg-paper hover:bg-paper-dark text-xs font-sans font-semibold text-ink shrink-0"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={trialConfirmOpen}
        title="Submit Free Trial Request?"
        description="Are you sure you want to send this free trial request to an administrator for approval?"
        confirmLabel="Yes, Submit Request"
        loading={requestingTrial}
        onConfirm={async () => {
          await handleRequestTrial();
          setTrialConfirmOpen(false);
        }}
        onCancel={() => setTrialConfirmOpen(false)}
      />
    </div>
  );
}
