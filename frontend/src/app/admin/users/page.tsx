'use client';

import { useEffect, useState, useCallback, FormEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { serverApi, UserPlanId } from '@/lib/api';
import {
  adminApi,
  AdminManagedUser,
  ManagedPlan,
  ManagedPlanId,
  canRemoveOrDemoteAdmin,
  useManagedPlans,
} from '@/lib/admin-api';
import { DataTable, DataTableColumn } from '@/components/ui/DataTable';
import { ConfirmDialog, Drawer, EmptyState, FormField } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 8;

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<AdminManagedUser[]>([]);
  const [planRequests, setPlanRequests] = useState<Array<{
    id: string;
    userId: string;
    username: string;
    targetPlanId: string;
    billingCycle: string;
    paymentMethod: string;
    transactionId: string;
    status: string;
    createdAt: number;
  }>>([]);
  const plans = useManagedPlans();
  const [livePlans, setLivePlans] = useState<ManagedPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AdminManagedUser['status']>('all');
  const [sortBy, setSortBy] = useState<'name' | 'tokens' | 'chats'>('name');
  const [page, setPage] = useState(1);

  // Add User Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    role: 'user' as 'user' | 'admin',
    plan: 'basic' as ManagedPlanId,
    temporaryPassword: '',
  });
  const [adding, setAdding] = useState(false);

  // Edit User Drawer
  const [editUser, setEditUser] = useState<AdminManagedUser | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    role: 'user' as 'user' | 'admin',
    plan: 'free' as UserPlanId,
    status: 'active' as AdminManagedUser['status'],
    messageAllowance: 0,
    resetUsed: false,
  });
  const [customQuotaByUser, setCustomQuotaByUser] = useState<Record<string, string>>({});
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [pendingActionConfirm, setPendingActionConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);
  const [editUsage, setEditUsage] = useState<{ questionsUsed: number; questionsLimit: number; tokensUsed: number; tokensLimit: number } | null>(null);
  const [editSessions, setEditSessions] = useState<Array<{ id: string; lastActiveAt: number; userAgent?: string }>>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete Confirm Dialog (type email to confirm)
  const [deleteTarget, setDeleteTarget] = useState<AdminManagedUser | null>(null);
  const [confirmEmailInput, setConfirmEmailInput] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [list, planList, reqList] = await Promise.all([
        adminApi.listUsers(),
        adminApi.getPlans(),
        serverApi.admin.getPlanRequests().catch(() => []),
      ]);
      setUsers(list);
      setLivePlans(planList);
      setPlanRequests(Array.isArray(reqList) ? reqList.filter((r) => r.status === 'pending') : []);
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'admin-users-load',
        message: err instanceof Error ? err.message : 'Failed to load users.',
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminApi.listUsers(),
      adminApi.getPlans(),
      serverApi.admin.getPlanRequests().catch(() => []),
    ])
      .then(([list, planList, reqList]) => {
        if (active) {
          setUsers(list);
          setLivePlans(planList);
          setPlanRequests(Array.isArray(reqList) ? reqList.filter((r) => r.status === 'pending') : []);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          showToast({
            type: 'error',
            key: 'admin-users-load',
            message: err instanceof Error ? err.message : 'Failed to load users.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const onRefresh = () => {
      void loadUsers();
    };
    window.addEventListener('nothi_admin_refresh', onRefresh);
    return () => {
      active = false;
      window.removeEventListener('nothi_admin_refresh', onRefresh);
    };
  }, [showToast, loadUsers]);

  const openEditDrawer = (u: AdminManagedUser) => {
    setEditUser(u);
    setEditForm({
      name: u.name || '',
      role: u.role,
      plan: u.plan || 'free',
      status: u.status,
      messageAllowance: u.messageAllowance ?? 0,
      resetUsed: false,
    });
    setEditUsage(null);
    setEditSessions([]);
    serverApi.admin
      .getUserUsage(u.id)
      .then((res) => setEditUsage(res))
      .catch(() => {});
    adminApi
      .getUserSessions(u.id)
      .then((s) => setEditSessions(s))
      .catch(() => {});
  };

  const handleTrialDecision = async (u: AdminManagedUser, decision: 'approved' | 'rejected', allowance = 3) => {
    setBusyUserId(u.id);
    try {
      await serverApi.admin.decideTrial(u.id, decision, decision === 'approved' ? allowance : undefined);
      showToast({
        type: 'success',
        key: `trial-${u.id}`,
        message:
          decision === 'approved'
            ? `Approved trial for ${u.username} (${allowance} messages).`
            : `Rejected trial for ${u.username}.`,
      });
      await loadUsers();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: `trial-err-${u.id}`,
        message: err instanceof Error ? err.message : 'Could not update trial status.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleQuickQuota = async (u: AdminManagedUser, allowance: number, resetUsed = false) => {
    if (!Number.isInteger(allowance) || allowance < 0) {
      showToast({ type: 'error', key: 'quota-val', message: 'Enter a valid non-negative integer quota.' });
      return;
    }
    setBusyUserId(u.id);
    try {
      await serverApi.admin.updateUserQuota(u.id, allowance, resetUsed);
      showToast({
        type: 'success',
        key: `quota-${u.id}`,
        message: `Updated ${u.username} message allowance to ${allowance}.`,
      });
      await loadUsers();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: `quota-err-${u.id}`,
        message: err instanceof Error ? err.message : 'Could not update quota.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleQuickPlan = async (u: AdminManagedUser, plan: UserPlanId) => {
    setBusyUserId(u.id);
    try {
      await serverApi.admin.updateUserPlan(u.id, plan);
      showToast({
        type: 'success',
        key: `plan-${u.id}`,
        message: `Assigned ${plan.toUpperCase()} plan to ${u.username}.`,
      });
      await loadUsers();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: `plan-err-${u.id}`,
        message: err instanceof Error ? err.message : 'Could not update plan.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleAddUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!addForm.name.trim() || !addForm.email.trim() || addForm.temporaryPassword.length < 8) {
      showToast({ type: 'error', key: 'add-user-val', message: 'Enter name, email, and password (8+ chars).' });
      return;
    }
    setAdding(true);
    try {
      await adminApi.createUser(addForm);
      showToast({ type: 'success', key: 'add-user-ok', message: `User ${addForm.email} added.` });
      setAddOpen(false);
      setAddForm({ name: '', email: '', role: 'user', plan: 'basic', temporaryPassword: '' });
      await loadUsers();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'add-user-err',
        message: err instanceof Error ? err.message : 'Failed to create user.',
      });
    } finally {
      setAdding(false);
    }
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editUser) return;

    // Enforce self/last-admin safeguards
    if (editForm.role !== 'admin' && editUser.role === 'admin') {
      const guard = canRemoveOrDemoteAdmin(users, currentUser?.id || '', editUser.id, 'demote');
      if (!guard.allowed) {
        showToast({ type: 'error', key: 'safeguard-demote', message: guard.reason || 'Action blocked.' });
        return;
      }
    }
    if (editForm.status !== 'active') {
      const guard = canRemoveOrDemoteAdmin(users, currentUser?.id || '', editUser.id, 'suspend');
      if (!guard.allowed) {
        showToast({ type: 'error', key: 'safeguard-suspend', message: guard.reason || 'Action blocked.' });
        return;
      }
    }

    setPendingActionConfirm({
      title: 'Save User Changes?',
      description: `Are you sure you want to update account settings for ${editUser.username}?`,
      confirmLabel: 'Yes, Save Changes',
      destructive: editForm.status !== 'active',
      run: async () => {
        setSavingEdit(true);
        try {
          if (editForm.status !== editUser.status) {
            await serverApi.admin.updateUserStatus(editUser.id, editForm.status);
          }
          if (editForm.plan !== editUser.plan) {
            await serverApi.admin.updateUserPlan(
              editUser.id,
              editForm.plan,
              editForm.messageAllowance !== editUser.messageAllowance ? editForm.messageAllowance : undefined
            );
          }
          if (
            (editForm.plan === editUser.plan && editForm.messageAllowance !== editUser.messageAllowance) ||
            editForm.resetUsed
          ) {
            await serverApi.admin.updateUserQuota(editUser.id, editForm.messageAllowance, editForm.resetUsed);
          }
          showToast({ type: 'success', key: `edit-user-${editUser.id}`, message: `Updated ${editUser.username}.` });
          setEditUser(null);
          await loadUsers();
        } catch (err: unknown) {
          showToast({
            type: 'error',
            key: 'edit-user-err',
            message: err instanceof Error ? err.message : 'Could not update user.',
          });
        } finally {
          setSavingEdit(false);
        }
      },
    });
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    const guard = canRemoveOrDemoteAdmin(users, currentUser?.id || '', deleteTarget.id, 'delete');
    if (!guard.allowed) {
      showToast({ type: 'error', key: 'safeguard-delete', message: guard.reason || 'Action blocked.' });
      setDeleteTarget(null);
      return;
    }

    setDeleting(true);
    try {
      await serverApi.admin.deleteUser(deleteTarget.id);
      showToast({ type: 'success', key: `del-user-${deleteTarget.id}`, message: `Removed ${deleteTarget.username}.` });
      setDeleteTarget(null);
      setConfirmEmailInput('');
      await loadUsers();
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'del-user-err',
        message: err instanceof Error ? err.message : 'Failed to delete user.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = users
    .filter((u) => {
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        u.username.toLowerCase().includes(q) ||
        (u.name && u.name.toLowerCase().includes(q));
      const matchS = statusFilter === 'all' || u.status === statusFilter;
      return matchQ && matchS;
    })
    .sort((a, b) => {
      if (sortBy === 'tokens') return (b.recordedTokensToday || 0) - (a.recordedTokensToday || 0);
      if (sortBy === 'chats') return (b.chatCount || 0) - (a.chatCount || 0);
      return (a.name || a.username).localeCompare(b.name || b.username);
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const columns: DataTableColumn<AdminManagedUser>[] = [
    {
      key: 'user',
      header: 'User',
      render: (u) => (
        <div className="min-w-0 max-w-[220px]">
          <div className="font-semibold text-ink truncate" title={u.name || u.username}>
            {u.name || u.username}
          </div>
          <div className="font-mono text-[11px] text-ink-muted truncate" title={u.username}>
            {u.username}
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => (
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-paper-dark text-ink capitalize">
            {u.role}
          </span>
          {u.isSuperAdmin && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-brass/20 text-ink border border-brass/40">
              Locked
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan & Trial',
      render: (u) => {
        const disabled = Boolean(u.isSuperAdmin) || u.role === 'admin' || busyUserId === u.id;
        return (
          <div className="space-y-1">
            <select
              aria-label={`Plan for ${u.username}`}
              value={u.plan}
              disabled={disabled}
              onChange={(e) => {
                const nextPlan = e.target.value as UserPlanId;
                setPendingActionConfirm({
                  title: 'Change User Plan?',
                  description: `Are you sure you want to assign the ${nextPlan.toUpperCase()} plan to ${u.username}?`,
                  confirmLabel: 'Yes, Update Plan',
                  run: () => handleQuickPlan(u, nextPlan),
                });
              }}
              className="px-2 py-1 rounded border border-border bg-paper text-xs font-semibold capitalize text-ink disabled:opacity-50"
            >
              <option value="free">Free</option>
              {(livePlans.length > 0 ? livePlans : plans).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="text-[11px] font-mono text-ink-muted capitalize">
              Trial: {u.trialStatus}
            </div>
          </div>
        );
      },
    },
    {
      key: 'quota',
      header: 'Messages (Used / Limit)',
      render: (u) => {
        const disabled = Boolean(u.isSuperAdmin) || u.role === 'admin' || busyUserId === u.id;
        const customVal = customQuotaByUser[u.id] ?? '';
        return (
          <div className="space-y-1.5 min-w-[170px]">
            <div className="font-mono text-xs text-ink">
              {u.plan === 'pro' || u.role === 'admin' ? 'Unlimited' : `${u.messagesUsed} / ${u.messageAllowance}`}
            </div>
            {!u.isSuperAdmin && u.role !== 'admin' && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    setPendingActionConfirm({
                      title: 'Update Message Allowance?',
                      description: `Are you sure you want to set ${u.username}'s message allowance to 3?`,
                      confirmLabel: 'Yes, Set 3',
                      run: () => handleQuickQuota(u, 3),
                    })
                  }
                  className="px-1.5 py-0.5 rounded border border-border bg-paper hover:bg-paper-dark text-[11px] font-mono cursor-pointer disabled:opacity-40"
                >
                  +3
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    setPendingActionConfirm({
                      title: 'Update Message Allowance?',
                      description: `Are you sure you want to set ${u.username}'s message allowance to 10?`,
                      confirmLabel: 'Yes, Set 10',
                      run: () => handleQuickQuota(u, 10),
                    })
                  }
                  className="px-1.5 py-0.5 rounded border border-border bg-paper hover:bg-paper-dark text-[11px] font-mono cursor-pointer disabled:opacity-40"
                >
                  +10
                </button>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  placeholder="Custom"
                  value={customVal}
                  onChange={(e) => setCustomQuotaByUser((prev) => ({ ...prev, [u.id]: e.target.value }))}
                  className="w-16 px-1.5 py-0.5 rounded border border-border bg-paper text-[11px] font-mono"
                />
                <button
                  type="button"
                  disabled={disabled || !customVal}
                  onClick={() =>
                    setPendingActionConfirm({
                      title: 'Update Message Allowance?',
                      description: `Are you sure you want to set ${u.username}'s message allowance to ${Number(customVal)}?`,
                      confirmLabel: 'Yes, Update Quota',
                      run: () => handleQuickQuota(u, Number(customVal)),
                    })
                  }
                  className="px-1.5 py-0.5 rounded bg-[#181c20] text-[#f5f0e8] text-[11px] font-sans cursor-pointer disabled:opacity-40"
                >
                  Set
                </button>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <span
          className={`px-2 py-0.5 rounded text-[11px] font-sans font-semibold capitalize ${
            u.status === 'active'
              ? 'bg-green-deep/10 text-green-deep'
              : 'bg-vermillion/10 text-vermillion'
          }`}
        >
          {u.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => {
        const deleteGuard = canRemoveOrDemoteAdmin(users, currentUser?.id || '', u.id, 'delete');
        const isProtected = Boolean(u.isSuperAdmin);
        return (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isProtected}
              title={isProtected ? 'Super Admin cannot be modified' : 'Edit user'}
              onClick={() => openEditDrawer(u)}
              className="px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-semibold text-ink hover:bg-paper-dark cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed min-h-[36px]"
            >
              Edit
            </button>
            <button
              type="button"
              disabled={isProtected || !deleteGuard.allowed}
              title={isProtected ? 'Super Admin cannot be deleted' : deleteGuard.reason || 'Remove user'}
              onClick={() => {
                setDeleteTarget(u);
                setConfirmEmailInput('');
              }}
              className="px-3 py-1.5 rounded-lg border border-vermillion/40 text-xs font-semibold text-vermillion hover:bg-vermillion/10 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed min-h-[36px]"
            >
              Remove
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Users</h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
            Manage user accounts, free-trial approvals, custom message quotas, and premium plans.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="px-4 py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-sans font-semibold hover:bg-[#252b31] cursor-pointer min-h-[44px] w-fit"
        >
          + Add User
        </button>
      </div>

      {/* Pending Plan Upgrade Requests */}
      {planRequests.length > 0 && (
        <section className="p-4 rounded-xl border border-green-deep/40 bg-green-deep/5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-ink">
              Pending Plan Upgrade Requests ({planRequests.length})
            </h2>
            <span className="text-xs font-sans text-ink-muted">
              Verify payment Transaction ID before approving
            </span>
          </div>
          <div className="space-y-2">
            {planRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-lg border border-border bg-paper-card"
              >
                <div className="min-w-0">
                  <p className="text-sm font-sans font-semibold text-ink">
                    {req.username}
                  </p>
                  <p className="text-xs font-sans text-ink-muted mt-0.5">
                    Requested <strong className="text-ink uppercase">{req.targetPlanId}</strong> ({req.billingCycle || 'monthly'}) via{' '}
                    <strong className="text-ink">{req.paymentMethod || 'bKash'}</strong> · TrxID:{' '}
                    <span className="font-mono text-ink">{req.transactionId || '—'}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyUserId === req.userId}
                    onClick={() =>
                      setPendingActionConfirm({
                        title: 'Approve Plan Upgrade?',
                        description: `Are you sure you want to approve the ${req.targetPlanId.toUpperCase()} plan for ${req.username} (TrxID: ${req.transactionId || 'N/A'})?`,
                        confirmLabel: 'Yes, Approve Plan',
                        run: async () => {
                          setBusyUserId(req.userId);
                          try {
                            await serverApi.admin.decidePlanRequest(req.userId, 'approved', req.targetPlanId);
                            showToast({ type: 'success', message: `Approved ${req.targetPlanId.toUpperCase()} plan for ${req.username}.` });
                            await loadUsers();
                          } finally {
                            setBusyUserId(null);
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
                    disabled={busyUserId === req.userId}
                    onClick={() =>
                      setPendingActionConfirm({
                        title: 'Reject Plan Upgrade?',
                        description: `Are you sure you want to reject the ${req.targetPlanId.toUpperCase()} plan request from ${req.username}?`,
                        confirmLabel: 'Yes, Reject',
                        destructive: true,
                        run: async () => {
                          setBusyUserId(req.userId);
                          try {
                            await serverApi.admin.decidePlanRequest(req.userId, 'rejected', req.targetPlanId);
                            showToast({ type: 'info', message: `Rejected plan request from ${req.username}.` });
                            await loadUsers();
                          } finally {
                            setBusyUserId(null);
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

      {/* Pending Free-Trial Approval Queue */}
      {users.some((u) => u.trialStatus === 'pending') && (
        <section className="p-4 rounded-xl border border-brass/50 bg-brass/10 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-ink">
              Pending Free-Trial Requests ({users.filter((u) => u.trialStatus === 'pending').length})
            </h2>
          </div>
          <div className="space-y-2">
            {users
              .filter((u) => u.trialStatus === 'pending')
              .map((u) => {
                const customVal = customQuotaByUser[u.id] ?? '';
                const disabled = busyUserId === u.id;
                return (
                  <div
                    key={u.id}
                    className="p-3 rounded-lg bg-paper border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-sans font-semibold text-ink truncate">
                          {u.name || u.username}
                        </p>
                        <p className="text-xs font-mono text-ink-muted truncate">{u.username}</p>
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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setPendingActionConfirm({
                            title: 'Approve Free Trial?',
                            description: `Are you sure you want to approve the free trial for ${u.username} with 3 messages?`,
                            confirmLabel: 'Yes, Approve (3)',
                            run: () => handleTrialDecision(u, 'approved', 3),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Approve (3)
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setPendingActionConfirm({
                            title: 'Approve Free Trial?',
                            description: `Are you sure you want to approve the free trial for ${u.username} with 10 messages?`,
                            confirmLabel: 'Yes, Approve (10)',
                            run: () => handleTrialDecision(u, 'approved', 10),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Approve (10)
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        placeholder="Custom"
                        value={customVal}
                        onChange={(e) => setCustomQuotaByUser((prev) => ({ ...prev, [u.id]: e.target.value }))}
                        className="w-20 px-2 py-1.5 rounded-lg border border-border bg-paper-light text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={disabled || !customVal}
                        onClick={() =>
                          setPendingActionConfirm({
                            title: 'Approve Free Trial?',
                            description: `Are you sure you want to approve the free trial for ${u.username} with ${Number(customVal)} messages?`,
                            confirmLabel: 'Yes, Approve',
                            run: () => handleTrialDecision(u, 'approved', Number(customVal)),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-green-deep text-green-deep hover:bg-green-deep/10 text-xs font-sans font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Approve Custom
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setPendingActionConfirm({
                            title: 'Reject Free Trial?',
                            description: `Are you sure you want to reject the free trial request from ${u.username}?`,
                            confirmLabel: 'Yes, Reject',
                            destructive: true,
                            run: () => handleTrialDecision(u, 'rejected'),
                          })
                        }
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

      {adminApi.isMockActive ? null : null}

      {/* Search, Filter & Sort Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name or email..."
          className="px-3.5 py-2 rounded-lg border border-border bg-paper-light text-sm font-sans text-ink w-full sm:w-64 min-h-[44px]"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | AdminManagedUser['status']);
            setPage(1);
          }}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-sm font-sans text-ink min-h-[44px]"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="banned">Banned</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'name' | 'tokens' | 'chats')}
          className="px-3 py-2 rounded-lg border border-border bg-paper-light text-sm font-sans text-ink min-h-[44px]"
        >
          <option value="name">Sort: Name</option>
          <option value="tokens">Sort: Tokens today</option>
          <option value="chats">Sort: Chat count</option>
        </select>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl border border-border bg-paper-light animate-pulse" />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={pageRows}
            rowKey={(u) => u.id}
            empty={<EmptyState title="No users found" description="Try clearing the search or status filter." />}
          />

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs font-sans text-ink-muted">
              <span>
                Page {safePage} of {totalPages} ({filtered.length} users)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded border border-border disabled:opacity-40 cursor-pointer min-h-[36px]"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded border border-border disabled:opacity-40 cursor-pointer min-h-[36px]"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add User Modal */}
      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add user"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAddUser}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-paper p-6 rounded-t-2xl sm:rounded-2xl border border-border shadow-2xl space-y-4"
          >
            <h2 className="font-heading text-lg font-bold text-ink">Add User</h2>
            <FormField label="Full Name" htmlFor="add-name">
              <input
                id="add-name"
                type="text"
                required
                value={addForm.name}
                onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              />
            </FormField>
            <FormField label="Email" htmlFor="add-email">
              <input
                id="add-email"
                type="email"
                required
                value={addForm.email}
                onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Role" htmlFor="add-role">
                <select
                  id="add-role"
                  value={addForm.role}
                  onChange={(e) => setAddForm({ ...addForm, role: e.target.value as 'user' | 'admin' })}
                  className="w-full px-3 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </FormField>
              <FormField label="Plan" htmlFor="add-plan">
                <select
                  id="add-plan"
                  value={addForm.plan}
                  onChange={(e) => setAddForm({ ...addForm, plan: e.target.value as ManagedPlanId })}
                  className="w-full px-3 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
                >
                  <option value="basic">Basic</option>
                  <option value="plus">Plus</option>
                  <option value="pro">Pro</option>
                </select>
              </FormField>
            </div>
            <FormField label="Temporary Password" htmlFor="add-pass" hint="Minimum 8 characters">
              <input
                id="add-pass"
                type="password"
                required
                minLength={8}
                value={addForm.temporaryPassword}
                onChange={(e) => setAddForm({ ...addForm, temporaryPassword: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="px-4 py-2.5 rounded-lg border border-border text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adding}
                className="px-5 py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-semibold cursor-pointer disabled:opacity-50 min-h-[44px]"
              >
                {adding ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit User Drawer */}
      <Drawer open={!!editUser} title={editUser ? `Edit ${editUser.username}` : 'Edit User'} onClose={() => setEditUser(null)}>
        {editUser && (
          <form onSubmit={handleSaveEdit} className="space-y-5">
            <FormField label="Display Name" htmlFor="edit-name">
              <input
                id="edit-name"
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              />
            </FormField>
            <FormField label="Role" htmlFor="edit-role">
              <select
                id="edit-role"
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value as 'user' | 'admin' })}
                className="w-full px-3 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
            </FormField>
            <FormField label="Plan" htmlFor="edit-plan">
              <select
                id="edit-plan"
                value={editForm.plan}
                onChange={(e) => setEditForm({ ...editForm, plan: e.target.value as UserPlanId })}
                className="w-full px-3 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              >
                <option value="free">Free</option>
                <option value="basic">Basic</option>
                <option value="plus">Plus</option>
                <option value="pro">Pro</option>
              </select>
            </FormField>
            <FormField label="Message Allowance" htmlFor="edit-quota">
              <div className="flex items-center gap-2">
                <input
                  id="edit-quota"
                  type="number"
                  min={0}
                  max={1000000}
                  value={editForm.messageAllowance}
                  onChange={(e) => setEditForm({ ...editForm, messageAllowance: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-light text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, messageAllowance: 3 })}
                  className="px-2.5 py-2 rounded-lg border border-border text-xs font-mono cursor-pointer"
                >
                  3
                </button>
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, messageAllowance: 10 })}
                  className="px-2.5 py-2 rounded-lg border border-border text-xs font-mono cursor-pointer"
                >
                  10
                </button>
              </div>
            </FormField>
            <label className="flex items-center gap-2 text-xs font-sans cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.resetUsed}
                onChange={(e) => setEditForm({ ...editForm, resetUsed: e.target.checked })}
              />
              <span>Reset messages used to 0</span>
            </label>
            <FormField label="Account Status" htmlFor="edit-status">
              <select
                id="edit-status"
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value as AdminManagedUser['status'] })}
                className="w-full px-3 py-2.5 rounded-lg border border-border bg-paper-light text-sm"
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="banned">Banned</option>
              </select>
            </FormField>

            {editUsage && (
              <div className="p-3.5 rounded-xl border border-border bg-paper-light space-y-2 text-xs font-sans">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">Live Usage</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await adminApi.resetUserQuota(editUser.id);
                      showToast({ type: 'info', key: `reset-q-${editUser.id}`, message: res.message });
                    }}
                    className="text-xs font-semibold text-green-deep hover:underline cursor-pointer"
                  >
                    Reset Quota
                  </button>
                </div>
                <div className="flex justify-between font-mono text-ink-muted">
                  <span>Questions today:</span>
                  <span>
                    {editUsage.questionsUsed} / {editUsage.questionsLimit}
                  </span>
                </div>
                <div className="flex justify-between font-mono text-ink-muted">
                  <span>Tokens today:</span>
                  <span>
                    {editUsage.tokensUsed.toLocaleString()} / {editUsage.tokensLimit.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {editSessions.length > 0 && (
              <div className="p-3.5 rounded-xl border border-border bg-paper-light space-y-2 text-xs font-sans">
                <div className="font-semibold text-ink">Recent Sessions</div>
                <div className="space-y-1.5">
                  {editSessions.map((s) => (
                    <div key={s.id} className="flex justify-between text-[11px] text-ink-muted">
                      <span className="truncate max-w-[170px]">{s.userAgent || s.id}</span>
                      <span className="font-mono shrink-0">{new Date(s.lastActiveAt).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="px-4 py-2.5 rounded-lg border border-border text-xs font-semibold cursor-pointer min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-semibold cursor-pointer disabled:opacity-50 min-h-[44px]"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Drawer>

      {/* Type-Email-to-Confirm Delete Dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Remove User Account"
        description={
          <>
            This permanently deletes <strong className="text-ink">{deleteTarget?.username}</strong> and revokes all active sessions.
          </>
        }
        confirmLabel="Remove User"
        destructive
        confirmInputTarget={deleteTarget?.username}
        confirmInputValue={confirmEmailInput}
        onConfirmInputChange={setConfirmEmailInput}
        loading={deleting}
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={!!pendingActionConfirm}
        title={pendingActionConfirm?.title || 'Confirm Action'}
        description={pendingActionConfirm?.description || 'Are you sure you want to proceed?'}
        confirmLabel={pendingActionConfirm?.confirmLabel || 'Confirm'}
        destructive={pendingActionConfirm?.destructive}
        loading={!!busyUserId}
        onConfirm={async () => {
          if (!pendingActionConfirm) return;
          await pendingActionConfirm.run();
          setPendingActionConfirm(null);
        }}
        onCancel={() => setPendingActionConfirm(null)}
      />
    </div>
  );
}
