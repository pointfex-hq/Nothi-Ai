'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { serverApi, ServerAuditLog } from '@/lib/api';
import { adminApi, AdminManagedUser } from '@/lib/admin-api';
import { formatAuditAction, formatAuditDetails } from '@/lib/audit-format';
import { ConfirmDialog, EmptyState } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

interface PlanRequestItem {
  id: string;
  userId: string;
  username: string;
  targetPlanId: string;
  billingCycle: string;
  paymentMethod: string;
  transactionId: string;
  status: string;
  createdAt: number;
}

export default function AdminRequestsPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [planRequests, setPlanRequests] = useState<PlanRequestItem[]>([]);
  const [logs, setLogs] = useState<ServerAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [userList, planReqs, auditLogs] = await Promise.all([
        adminApi.listUsers(),
        serverApi.admin.getPlanRequests().catch(() => []),
        serverApi.admin.getAuditLogs().catch(() => []),
      ]);
      setUsers(userList);
      setPlanRequests(Array.isArray(planReqs) ? planReqs.filter((r) => r.status === 'pending') : []);
      setLogs(Array.isArray(auditLogs) ? auditLogs.slice(0, 10) : []);
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'admin-requests-load',
        message: err instanceof Error ? err.message : 'Failed to load user requests.',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminApi.listUsers(),
      serverApi.admin.getPlanRequests().catch(() => []),
      serverApi.admin.getAuditLogs().catch(() => []),
    ])
      .then(([userList, planReqs, auditLogs]) => {
        if (!active) return;
        setUsers(userList);
        setPlanRequests(Array.isArray(planReqs) ? planReqs.filter((r) => r.status === 'pending') : []);
        setLogs(Array.isArray(auditLogs) ? auditLogs.slice(0, 10) : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        showToast({
          type: 'error',
          key: 'admin-requests-load',
          message: err instanceof Error ? err.message : 'Failed to load user requests.',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const trialUsers = users.filter((u) => u.trialStatus === 'pending');
  const totalPending = planRequests.length + trialUsers.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">User Requests</h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
            Review, approve, or reject all pending plan upgrades, free-trial requests, and account deletion requests in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg border border-border bg-paper-card text-xs font-sans font-semibold text-ink">
            {totalPending} Pending
          </span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-3 py-1.5 rounded-lg border border-border bg-paper-card hover:bg-paper-light text-xs font-sans font-semibold text-ink cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-6 rounded-xl border border-border bg-paper-card text-sm font-sans text-ink-muted">
          Loading user requests...
        </div>
      ) : totalPending === 0 ? (
        <EmptyState
          title="No pending user requests"
          description="All plan upgrade, free-trial, and account deletion requests have been processed."
        />
      ) : (
        <div className="space-y-6">
          {/* Plan Upgrade Requests */}
          {planRequests.length > 0 && (
            <section className="p-4 rounded-xl border border-green-deep/40 bg-green-deep/5 space-y-3">
              <h2 className="font-heading text-base font-bold text-ink">
                Plan Upgrade Requests ({planRequests.length})
              </h2>
              <div className="space-y-2">
                {planRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-lg border border-border bg-paper-card"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-sans font-semibold text-ink">{req.username}</p>
                      <p className="text-xs font-sans text-ink-muted mt-0.5">
                        Requested <strong className="text-ink uppercase">{req.targetPlanId}</strong> ({req.billingCycle || 'monthly'}) via{' '}
                        <strong className="text-ink">{req.paymentMethod || 'bKash'}</strong> · TrxID:{' '}
                        <span className="font-mono text-ink">{req.transactionId || '—'}</span> ·{' '}
                        {new Date(req.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.userId}
                        onClick={() =>
                          setConfirmState({
                            title: 'Approve Plan Upgrade?',
                            description: `Are you sure you want to approve the ${req.targetPlanId.toUpperCase()} plan for ${req.username} (TrxID: ${req.transactionId || 'N/A'})?`,
                            confirmLabel: 'Yes, Approve Plan',
                            run: async () => {
                              setBusyId(req.userId);
                              try {
                                await serverApi.admin.decidePlanRequest(req.userId, 'approved', req.targetPlanId);
                                showToast({ type: 'success', message: `Approved ${req.targetPlanId.toUpperCase()} plan for ${req.username}.` });
                                await loadAll();
                              } finally {
                                setBusyId(null);
                              }
                            },
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Approve Plan
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.userId}
                        onClick={() =>
                          setConfirmState({
                            title: 'Reject Plan Upgrade?',
                            description: `Are you sure you want to reject the ${req.targetPlanId.toUpperCase()} plan request from ${req.username}?`,
                            confirmLabel: 'Yes, Reject',
                            destructive: true,
                            run: async () => {
                              setBusyId(req.userId);
                              try {
                                await serverApi.admin.decidePlanRequest(req.userId, 'rejected', req.targetPlanId);
                                showToast({ type: 'info', message: `Rejected plan request from ${req.username}.` });
                                await loadAll();
                              } finally {
                                setBusyId(null);
                              }
                            },
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-vermillion/40 text-vermillion hover:bg-vermillion/10 text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Free-Trial Requests */}
          {trialUsers.length > 0 && (
            <section className="p-4 rounded-xl border border-brass/50 bg-brass/10 space-y-3">
              <h2 className="font-heading text-base font-bold text-ink">
                Free-Trial Requests ({trialUsers.length})
              </h2>
              <div className="space-y-2">
                {trialUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-lg border border-border bg-paper-card"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-sans font-semibold text-ink">
                        {u.name || u.username} <span className="text-xs font-mono text-ink-muted">({u.username})</span>
                      </p>
                      <p className="text-xs font-sans text-ink-muted mt-0.5">
                        Reason: {u.trialReason || 'No reason provided'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() =>
                          setConfirmState({
                            title: 'Approve Free Trial?',
                            description: `Are you sure you want to approve the free trial for ${u.username} with 3 messages?`,
                            confirmLabel: 'Yes, Approve (3)',
                            run: async () => {
                              setBusyId(u.id);
                              try {
                                await serverApi.admin.decideTrial(u.id, 'approved', 3);
                                showToast({ type: 'success', message: `Approved 3 messages for ${u.username}.` });
                                await loadAll();
                              } finally {
                                setBusyId(null);
                              }
                            },
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Approve (3)
                      </button>
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() =>
                          setConfirmState({
                            title: 'Reject Free Trial?',
                            description: `Are you sure you want to reject the free trial request from ${u.username}?`,
                            confirmLabel: 'Yes, Reject',
                            destructive: true,
                            run: async () => {
                              setBusyId(u.id);
                              try {
                                await serverApi.admin.decideTrial(u.id, 'rejected');
                                showToast({ type: 'info', message: `Rejected free trial for ${u.username}.` });
                                await loadAll();
                              } finally {
                                setBusyId(null);
                              }
                            },
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-vermillion/40 text-vermillion hover:bg-vermillion/10 text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>
      )}

      {/* Recent Activity Logs */}
      <section className="p-4 rounded-xl border border-border bg-paper-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-base font-bold text-ink">Recent Approval & Activity Logs</h2>
          <Link href="/admin/logs" className="text-xs font-sans font-semibold text-green-deep hover:underline">
            View all logs →
          </Link>
        </div>
        {logs.length === 0 ? (
          <p className="text-xs font-sans text-ink-muted">No recent activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {logs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs font-sans">
                <div>
                  <span className="font-semibold text-ink">{formatAuditAction(log.action)}</span>
                  <span className="text-ink-muted"> — {formatAuditDetails(log.action, log.details)}</span>
                </div>
                <span className="text-ink-muted shrink-0">{new Date(log.timestamp).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive={confirmState?.destructive}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const run = confirmState?.run;
          setConfirmState(null);
          if (run) void run();
        }}
      />
    </div>
  );
}
