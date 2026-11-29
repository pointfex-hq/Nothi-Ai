'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { serverApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ConfirmDialog } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

export interface NotificationMeta {
  userId?: string;
  username?: string;
  targetPlanId?: string;
  planName?: string;
  billingCycle?: string;
  reason?: string;
  status?: 'pending' | 'approved' | 'rejected';
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  meta?: NotificationMeta;
  isRead: boolean;
  createdAt: number;
}

interface NotificationBellProps {
  variant?: 'light' | 'dark';
}

interface PendingDecision {
  notif: NotificationItem;
  decision: 'approved' | 'rejected';
  allowance?: number;
}

export function NotificationBell({ variant = 'light' }: NotificationBellProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<PendingDecision | null>(null);
  const [deciding, setDeciding] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await serverApi.notifications.list();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    const fetchNow = async () => {
      try {
        const res = await serverApi.notifications.list();
        if (!active) return;
        setNotifications(res.notifications || []);
        setUnreadCount(res.unreadCount || 0);
      } catch {
        // ignore transient errors
      }
    };
    void fetchNow();
    const timer = setInterval(() => {
      void fetchNow();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadNotifications();
    }
  };

  const handleMarkRead = async (id?: string) => {
    setLoading(true);
    try {
      const res = await serverApi.notifications.markRead(id);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDecision = async () => {
    if (!pendingDecision) return;
    const { notif, decision, allowance } = pendingDecision;
    const targetUserId = notif.meta?.userId;
    if (!targetUserId) {
      setPendingDecision(null);
      return;
    }
    setDeciding(true);
    try {
      if (notif.type === 'TRIAL_REQUESTED') {
        await serverApi.admin.decideTrial(targetUserId, decision, decision === 'approved' ? allowance ?? 3 : undefined);
      } else if (notif.type === 'PLAN_REQUESTED') {
        await serverApi.admin.decidePlanRequest(targetUserId, decision, notif.meta?.targetPlanId || 'basic');
      } else if (notif.type === 'ACCOUNT_DELETION_REQUESTED') {
        if (decision === 'approved') {
          await serverApi.admin.deleteUser(targetUserId);
        } else {
          await serverApi.notifications.markRead(notif.id);
        }
      }
      await loadNotifications();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('nothi_admin_refresh'));
      }
      showToast({
        type: 'success',
        key: `notif-dec-${notif.id}`,
        message: decision === 'approved' ? 'Request approved and user notified.' : 'Request declined and user notified.',
      });
      setPendingDecision(null);
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: `notif-dec-err-${notif.id}`,
        message: err instanceof Error ? err.message : 'Could not process decision.',
      });
    } finally {
      setDeciding(false);
    }
  };

  const buttonClasses =
    variant === 'dark'
      ? 'relative p-2 rounded-lg border border-[#323940] bg-[#20262c] text-[#f5f0e8] hover:bg-[#252b31] transition-colors cursor-pointer'
      : 'relative p-2 rounded-full border border-border/80 bg-paper text-ink hover:bg-paper-dark transition-colors cursor-pointer';

  const isAdmin = user?.role === 'admin';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className={buttonClasses}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        title="Notifications"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-vermillion text-paper text-[10px] font-mono font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-border bg-paper-light text-ink shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 bg-paper">
            <span className="font-heading text-sm font-bold text-ink">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleMarkRead()}
                className="text-xs font-sans font-semibold text-green-deep hover:underline cursor-pointer disabled:opacity-50"
              >
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs font-sans text-ink-muted">
                No notifications yet. Updates about trial requests, message allowances, and plans will appear here.
              </div>
            ) : (
              notifications.map((n) => {
                const canDecide =
                  isAdmin &&
                  (n.type === 'TRIAL_REQUESTED' ||
                    n.type === 'PLAN_REQUESTED' ||
                    n.type === 'ACCOUNT_DELETION_REQUESTED') &&
                  Boolean(n.meta?.userId) &&
                  (!n.meta?.status || n.meta.status === 'pending');
                const resolvedStatus = n.meta?.status === 'approved' || n.meta?.status === 'rejected' ? n.meta.status : null;

                return (
                  <div
                    key={n.id}
                    className={`p-3.5 transition-colors ${n.isRead ? 'opacity-80' : 'bg-green-deep/5'}`}
                  >
                    <div
                      onClick={() => {
                        if (!n.isRead) void handleMarkRead(n.id);
                      }}
                      className="cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-sans font-semibold text-ink">{n.title}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {resolvedStatus && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold capitalize ${
                                resolvedStatus === 'approved'
                                  ? 'bg-green-deep/10 text-green-deep'
                                  : 'bg-vermillion/10 text-vermillion'
                              }`}
                            >
                              {resolvedStatus}
                            </span>
                          )}
                          {!n.isRead && <span className="w-2 h-2 rounded-full bg-green-deep mt-0.5" />}
                        </div>
                      </div>
                      <p className="text-xs font-sans text-ink-muted mt-1 leading-relaxed">{n.message}</p>
                      <span className="block text-[10px] font-mono text-ink-muted mt-1.5">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {canDecide && (
                      <div className="flex items-center gap-1.5 flex-wrap mt-2.5 pt-2 border-t border-border/50">
                        {n.type === 'TRIAL_REQUESTED' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setPendingDecision({ notif: n, decision: 'approved', allowance: 3 })}
                              className="px-2.5 py-1 rounded-md bg-green-deep hover:bg-green-mid text-paper text-[11px] font-sans font-semibold cursor-pointer"
                            >
                              Approve (3)
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDecision({ notif: n, decision: 'approved', allowance: 10 })}
                              className="px-2.5 py-1 rounded-md bg-green-deep hover:bg-green-mid text-paper text-[11px] font-sans font-semibold cursor-pointer"
                            >
                              Approve (10)
                            </button>
                          </>
                        ) : n.type === 'ACCOUNT_DELETION_REQUESTED' ? (
                          <button
                            type="button"
                            onClick={() => setPendingDecision({ notif: n, decision: 'approved' })}
                            className="px-2.5 py-1 rounded-md bg-vermillion text-paper text-[11px] font-sans font-semibold cursor-pointer"
                          >
                            Approve Deletion
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDecision({ notif: n, decision: 'approved' })}
                            className="px-2.5 py-1 rounded-md bg-green-deep hover:bg-green-mid text-paper text-[11px] font-sans font-semibold cursor-pointer"
                          >
                            Approve Plan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPendingDecision({ notif: n, decision: 'rejected' })}
                          className="px-2.5 py-1 rounded-md border border-vermillion/40 text-vermillion hover:bg-vermillion/10 text-[11px] font-sans font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!pendingDecision}
        title={
          pendingDecision?.decision === 'approved'
            ? 'Approve Request?'
            : 'Decline Request?'
        }
        description={
          pendingDecision?.notif.type === 'TRIAL_REQUESTED'
            ? pendingDecision.decision === 'approved'
              ? `Are you sure you want to approve the free trial for ${pendingDecision.notif.meta?.username || 'this user'} with ${pendingDecision.allowance ?? 3} messages?`
              : `Are you sure you want to decline the free trial request from ${pendingDecision?.notif.meta?.username || 'this user'}?`
            : pendingDecision?.decision === 'approved'
            ? `Are you sure you want to approve the ${pendingDecision.notif.meta?.planName || 'requested'} plan for ${pendingDecision.notif.meta?.username || 'this user'}?`
            : `Are you sure you want to decline this plan upgrade request?`
        }
        confirmLabel={pendingDecision?.decision === 'approved' ? 'Yes, Approve' : 'Yes, Reject'}
        destructive={pendingDecision?.decision === 'rejected'}
        loading={deciding}
        onConfirm={handleConfirmDecision}
        onCancel={() => setPendingDecision(null)}
      />
    </div>
  );
}
