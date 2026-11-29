'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { serverApi, ServerAuditLog, ServerUsageLimits } from '@/lib/api';
import { formatAuditAction, formatAuditDetails } from '@/lib/audit-format';
import { adminApi, AdminManagedUser, KbFileRecord } from '@/lib/admin-api';
import { StatCard, EmptyState, ConfirmDialog } from '@/components/ui/Primitives';
import { useToast, isExpectedSilentError } from '@/components/ui/ToastProvider';

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [logs, setLogs] = useState<ServerAuditLog[]>([]);
  const [planRequests, setPlanRequests] = useState<
    Array<{
      id: string;
      userId: string;
      username: string;
      targetPlanId: string;
      billingCycle: string;
      paymentMethod: string;
      transactionId: string;
      status: string;
      createdAt: number;
    }>
  >([]);
  const [planConfirm, setPlanConfirm] = useState<{
    userId: string;
    username: string;
    plan: string;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [kbFiles, setKbFiles] = useState<KbFileRecord[]>([]);
  const [limits, setLimits] = useState<ServerUsageLimits | null>(null);
  const [health, setHealth] = useState<{ status: string; latencyMs: number } | null>(null);
  const [decidingUserId, setDecidingUserId] = useState<string | null>(null);
  const [customTrialCount, setCustomTrialCount] = useState<Record<string, string>>({});
  const [trialConfirm, setTrialConfirm] = useState<{
    userId: string;
    username: string;
    decision: 'approved' | 'rejected';
    allowance: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const t0 = Date.now();
      try {
        const [uRes, lRes, kbRes, limRes, hRes, prRes] = await Promise.all([
          adminApi.listUsers().catch((err) => {
            if (!isExpectedSilentError(err)) {
              showToast({ type: 'error', key: 'admin-dash-users', message: 'Could not load user counts.' });
            }
            return [] as AdminManagedUser[];
          }),
          serverApi.admin.getAuditLogs().catch(() => [] as ServerAuditLog[]),
          adminApi.getKbFiles().catch(() => [] as KbFileRecord[]),
          serverApi.admin.getUsageLimits().catch(() => null),
          serverApi.health().catch(() => ({ status: 'unreachable' })),
          serverApi.admin.getPlanRequests().catch(() => []),
        ]);
        if (!cancelled) {
          setUsers(uRes);
          setLogs(lRes);
          setKbFiles(kbRes);
          setLimits(limRes);
          setHealth({ status: hRes.status, latencyMs: Date.now() - t0 });
          setPlanRequests(prRes);
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    const onRefresh = () => {
      void load();
    };
    window.addEventListener('nothi_admin_refresh', onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('nothi_admin_refresh', onRefresh);
    };
  }, [showToast]);

  const totalChats = users.reduce((s, u) => s + (u.chatCount || 0), 0);
  const tokensToday = users.reduce((s, u) => s + (u.recordedTokensToday || 0), 0);
  const pendingTrials = users.filter((u) => u.trialStatus === 'pending').length;
  const activeUsers = users.filter((u) => u.status === 'active').length;

  const maxTokensUser = Math.max(1, ...users.map((u) => u.recordedTokensToday || 0));
  const pendingTrialUsers = users.filter((u) => u.trialStatus === 'pending');

  const handleTrialDecision = async (userId: string, username: string, decision: 'approved' | 'rejected', allowance = 3) => {
    setDecidingUserId(userId);
    try {
      await serverApi.admin.decideTrial(userId, decision, decision === 'approved' ? allowance : undefined);
      const [uRes, lRes] = await Promise.all([
        adminApi.listUsers(),
        serverApi.admin.getAuditLogs().catch(() => logs),
      ]);
      setUsers(uRes);
      setLogs(lRes);
      showToast({
        type: 'success',
        key: `dash-trial-${userId}`,
        message:
          decision === 'approved'
            ? `Approved trial for ${username} (${allowance} messages).`
            : `Rejected trial for ${username}.`,
      });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: `dash-trial-err-${userId}`,
        message: err instanceof Error ? err.message : 'Could not process trial decision.',
      });
    } finally {
      setDecidingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Admin Dashboard</h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
            Live system telemetry, incoming activity, and governance overview.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-paper-light border border-border text-xs font-mono text-ink-muted">
            v1.2.0 • {health?.status === 'ok' ? `API OK (${health.latencyMs}ms)` : 'API Offline'}
          </span>
          <Link
            href="/admin/users"
            className="px-4 py-2 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-sans font-semibold hover:bg-[#252b31] transition-colors"
          >
            Manage Users
          </Link>
          <Link
            href="/admin/plans"
            className="px-4 py-2 rounded-lg border border-border bg-paper-light text-ink text-xs font-sans font-semibold hover:bg-paper-dark transition-colors"
          >
            Edit Pricing
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-border bg-paper-light animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            accent="admin"
            label="Total Users"
            value={users.length}
            hint={`${activeUsers} active accounts`}
          />
          <StatCard
            accent="admin"
            label="Pending Trial Requests"
            value={pendingTrials}
            hint={pendingTrials > 0 ? 'Awaiting admin decision' : 'No pending requests'}
          />
          <StatCard
            accent="admin"
            label="Chats & Incoming Sessions"
            value={totalChats}
            hint={`${kbFiles.length} KB documents`}
          />
          <StatCard
            accent="admin"
            label="Tokens Recorded Today"
            value={tokensToday.toLocaleString()}
            hint={limits ? `Budget: ${limits.dailyTokenBudget.toLocaleString()}/user` : undefined}
          />
        </div>
      )}

      {/* Pending Plan Upgrade Requests Queue */}
      {!loading && planRequests.some((r) => r.status === 'pending') && (
        <section className="p-5 rounded-xl border border-green-deep/40 bg-green-deep/5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
            <h2 className="font-heading text-lg font-bold text-ink">
              Pending Plan Upgrade Requests ({planRequests.filter((r) => r.status === 'pending').length})
            </h2>
            <Link href="/admin/users" className="text-xs font-sans font-semibold text-green-deep hover:underline">
              Open User Management →
            </Link>
          </div>
          <div className="space-y-2.5">
            {planRequests
              .filter((r) => r.status === 'pending')
              .map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-lg bg-paper border border-border flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-sans font-semibold text-ink">{r.username}</span>
                      <span className="px-2 py-0.5 rounded bg-green-deep/10 text-green-deep text-[11px] font-sans font-semibold uppercase">
                        {r.targetPlanId}
                      </span>
                      <span className="text-[11px] font-mono text-ink-muted">
                        • {new Date(r.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs font-sans text-ink-muted">
                      <span className="font-semibold text-ink">Payment: </span>
                      <span className="uppercase">{r.paymentMethod}</span> •{' '}
                      <span className="font-semibold text-ink">Transaction ID: </span>
                      <span className="font-mono text-ink">{r.transactionId}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={!!decidingUserId}
                      onClick={() =>
                        setPlanConfirm({
                          userId: r.userId,
                          username: r.username,
                          plan: r.targetPlanId,
                          decision: 'approved',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Approve Plan
                    </button>
                    <button
                      type="button"
                      disabled={!!decidingUserId}
                      onClick={() =>
                        setPlanConfirm({
                          userId: r.userId,
                          username: r.username,
                          plan: r.targetPlanId,
                          decision: 'rejected',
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

      {/* Pending Free-Trial Requests Queue */}
      {!loading && pendingTrialUsers.length > 0 && (
        <section className="p-5 rounded-xl border border-brass/50 bg-brass/10 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-brass/30 pb-2.5">
            <h2 className="font-heading text-lg font-bold text-ink">
              Pending Free-Trial Requests ({pendingTrialUsers.length})
            </h2>
            <Link href="/admin/users" className="text-xs font-sans font-semibold text-green-deep hover:underline">
              Open User Management →
            </Link>
          </div>
          <div className="space-y-2.5">
            {pendingTrialUsers.map((u) => {
              const busy = decidingUserId === u.id;
              return (
                <div
                  key={u.id}
                  className="p-3.5 rounded-lg bg-paper border border-border flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-sans font-semibold text-ink">{u.name || u.username}</span>
                      <span className="text-xs font-mono text-ink-muted">{u.username}</span>
                      {u.trialRequestedAt && (
                        <span className="text-[11px] font-mono text-ink-muted">
                          • {new Date(u.trialRequestedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-sans text-ink-muted">
                      <span className="font-semibold text-ink">Reason: </span>
                      {u.trialReason || 'No reason provided'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setTrialConfirm({ userId: u.id, username: u.username, decision: 'approved', allowance: 3 })}
                      className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Approve (3)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setTrialConfirm({ userId: u.id, username: u.username, decision: 'approved', allowance: 10 })}
                      className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Approve (10)
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      placeholder="Custom"
                      value={customTrialCount[u.id] ?? ''}
                      onChange={(e) => setCustomTrialCount((prev) => ({ ...prev, [u.id]: e.target.value }))}
                      className="w-20 px-2 py-1.5 rounded-lg border border-border bg-paper-light text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={busy || !customTrialCount[u.id]}
                      onClick={() => setTrialConfirm({ userId: u.id, username: u.username, decision: 'approved', allowance: Number(customTrialCount[u.id]) })}
                      className="px-3 py-1.5 rounded-lg border border-green-deep text-green-deep hover:bg-green-deep/10 text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Approve Custom
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setTrialConfirm({ userId: u.id, username: u.username, decision: 'rejected', allowance: 0 })}
                      className="px-3 py-1.5 rounded-lg border border-vermillion/40 text-vermillion hover:bg-vermillion/10 text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Lightweight CSS Bar Chart + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Lightweight Quota / Token Bars */}
        <section className="p-5 rounded-xl border border-border bg-paper-light space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-heading text-lg font-bold text-ink">Token Usage by Account (Today)</h2>
            <Link href="/admin/users" className="text-xs font-sans font-semibold text-green-deep hover:underline">
              All Users →
            </Link>
          </div>
          {users.length === 0 ? (
            <EmptyState title="No user telemetry yet" description="Registered users and daily token counts will appear here." />
          ) : (
            <div className="space-y-3">
              {users.slice(0, 6).map((u) => {
                const pct = Math.min(100, Math.round(((u.recordedTokensToday || 0) / maxTokensUser) * 100));
                return (
                  <div key={u.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-sans">
                      <span className="truncate font-medium text-ink max-w-[60%]" title={u.username}>
                        {u.username}
                      </span>
                      <span className="font-mono text-ink-muted">{(u.recordedTokensToday || 0).toLocaleString()}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-paper-dark overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#c9a66b] transition-all duration-200"
                        style={{ width: `${Math.max(pct, u.recordedTokensToday > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Activity */}
        <section className="p-5 rounded-xl border border-border bg-paper-light space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-heading text-lg font-bold text-ink">Recent Activity</h2>
            <Link href="/admin/logs" className="text-xs font-sans font-semibold text-green-deep hover:underline">
              View All Logs →
            </Link>
          </div>
          {logs.length === 0 ? (
            <EmptyState title="No activity logged" description="User sign-ins, policy updates, and account actions appear here." />
          ) : (
            <div className="space-y-2">
              {logs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-lg border border-border/70 bg-paper flex items-center justify-between gap-3 text-xs font-sans"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-ink">{formatAuditAction(log.action)}</span>
                    <p className="text-ink-muted truncate" title={formatAuditDetails(log.details, log.targetId)}>
                      {formatAuditDetails(log.details, log.targetId)}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={!!trialConfirm}
        title={trialConfirm?.decision === 'approved' ? 'Approve Free Trial?' : 'Reject Free Trial?'}
        description={
          trialConfirm?.decision === 'approved'
            ? `Are you sure you want to approve the free trial for ${trialConfirm.username} with ${trialConfirm.allowance} messages?`
            : `Are you sure you want to reject the free trial request from ${trialConfirm?.username}?`
        }
        confirmLabel={trialConfirm?.decision === 'approved' ? 'Yes, Approve' : 'Yes, Reject'}
        destructive={trialConfirm?.decision === 'rejected'}
        loading={!!decidingUserId}
        onConfirm={async () => {
          if (!trialConfirm) return;
          await handleTrialDecision(trialConfirm.userId, trialConfirm.username, trialConfirm.decision, trialConfirm.allowance);
          setTrialConfirm(null);
        }}
        onCancel={() => setTrialConfirm(null)}
      />

      <ConfirmDialog
        open={!!planConfirm}
        title={planConfirm?.decision === 'approved' ? 'Approve Plan Upgrade?' : 'Reject Plan Upgrade?'}
        description={
          planConfirm?.decision === 'approved'
            ? `Are you sure you want to approve the ${planConfirm.plan.toUpperCase()} plan for ${planConfirm.username}?`
            : `Are you sure you want to reject the ${planConfirm?.plan.toUpperCase()} plan request from ${planConfirm?.username}?`
        }
        confirmLabel={planConfirm?.decision === 'approved' ? 'Yes, Approve Plan' : 'Yes, Reject'}
        destructive={planConfirm?.decision === 'rejected'}
        loading={!!decidingUserId}
        onConfirm={async () => {
          if (!planConfirm) return;
          setDecidingUserId(planConfirm.userId);
          try {
            await serverApi.admin.decidePlanRequest(planConfirm.userId, planConfirm.decision, planConfirm.plan);
            const [uRes, lRes, prRes] = await Promise.all([
              adminApi.listUsers(),
              serverApi.admin.getAuditLogs().catch(() => logs),
              serverApi.admin.getPlanRequests().catch(() => planRequests),
            ]);
            setUsers(uRes);
            setLogs(lRes);
            setPlanRequests(prRes);
            showToast({
              type: 'success',
              key: `dash-plan-${planConfirm.userId}`,
              message:
                planConfirm.decision === 'approved'
                  ? `Approved ${planConfirm.plan} plan for ${planConfirm.username}.`
                  : `Rejected plan request for ${planConfirm.username}.`,
            });
            setPlanConfirm(null);
          } catch (err: unknown) {
            showToast({
              type: 'error',
              key: `dash-plan-err-${planConfirm.userId}`,
              message: err instanceof Error ? err.message : 'Could not process plan decision.',
            });
          } finally {
            setDecidingUserId(null);
          }
        }}
        onCancel={() => setPlanConfirm(null)}
      />
    </div>
  );
}
