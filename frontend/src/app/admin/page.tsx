'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { serverApi, ServerAuditLog, ServerUsageLimits } from '@/lib/api';
import { adminApi, AdminManagedUser, KbFileRecord } from '@/lib/admin-api';
import { StatCard, EmptyState, DemoBanner } from '@/components/ui/Primitives';
import { useToast, isExpectedSilentError } from '@/components/ui/ToastProvider';

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [logs, setLogs] = useState<ServerAuditLog[]>([]);
  const [kbFiles, setKbFiles] = useState<KbFileRecord[]>([]);
  const [limits, setLimits] = useState<ServerUsageLimits | null>(null);
  const [health, setHealth] = useState<{ status: string; latencyMs: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const t0 = Date.now();
      try {
        const [uRes, lRes, kbRes, limRes, hRes] = await Promise.all([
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
        ]);
        if (!cancelled) {
          setUsers(uRes);
          setLogs(lRes);
          setKbFiles(kbRes);
          setLimits(limRes);
          setHealth({ status: hRes.status, latencyMs: Date.now() - t0 });
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const totalChats = users.reduce((s, u) => s + (u.chatCount || 0), 0);
  const tokensToday = users.reduce((s, u) => s + (u.recordedTokensToday || 0), 0);
  const indexedKb = kbFiles.filter((f) => f.status === 'indexed').length;
  const verifiedKb = kbFiles.filter((f) => f.verifiedForCitation).length;
  const failedLogs = logs.filter((l) => l.action.toLowerCase().includes('fail')).length;
  const activeUsers = users.filter((u) => u.status === 'active').length;

  const maxTokensUser = Math.max(1, ...users.map((u) => u.recordedTokensToday || 0));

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

      {adminApi.isMockActive && <DemoBanner />}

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
            label="Chats & Incoming Sessions"
            value={totalChats}
            hint={`${failedLogs} failed events logged`}
          />
          <StatCard
            accent="admin"
            label="Tokens Recorded Today"
            value={tokensToday.toLocaleString()}
            hint={limits ? `Budget: ${limits.dailyTokenBudget.toLocaleString()}/user` : undefined}
          />
          <StatCard
            accent="admin"
            label="Knowledge Base Files"
            value={`${indexedKb}/${kbFiles.length}`}
            hint={`${verifiedKb} verified for citation • API ${health?.status === 'ok' ? `${health.latencyMs}ms` : 'offline'}`}
          />
        </div>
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
                    <span className="font-semibold text-ink">{log.action}</span>
                    <p className="text-ink-muted truncate" title={log.details || log.targetId || ''}>
                      {log.details || log.targetId || '—'}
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
    </div>
  );
}
