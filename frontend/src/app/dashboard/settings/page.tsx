'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useAuth, clearChatCaches } from '@/lib/auth';
import { useLang } from '@/lib/lang';
import { apiRequest, serverApi } from '@/lib/api';
import { useWorkspaceTheme, WorkspaceTheme } from '@/lib/workspacePrefs';
import { ConfirmDialog, FormField } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

interface UserSessionItem {
  id: string;
  createdAt?: number;
  expiresAt?: number;
  current?: boolean;
}

export default function UserSettingsPage() {
  const { user, updateProfile } = useAuth();
  const { lang, setLang } = useLang();
  const { showToast } = useToast();
  const [theme, setTheme] = useWorkspaceTheme();

  const [name, setName] = useState(user?.name || '');
  const [email] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);

  const [emailAlerts, setEmailAlerts] = useState(true);
  const [sessions, setSessions] = useState<UserSessionItem[]>([]);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [profileConfirmOpen, setProfileConfirmOpen] = useState(false);
  const [revokeSessionTarget, setRevokeSessionTarget] = useState<UserSessionItem | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingChats, setClearingChats] = useState(false);
  const [deleteReqOpen, setDeleteReqOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [submittingDelete, setSubmittingDelete] = useState(false);

  useEffect(() => {
    apiRequest<{ sessions?: UserSessionItem[] } | UserSessionItem[]>('/api/auth/sessions')
      .then((res) => setSessions(Array.isArray(res) ? res : res.sessions || []))
      .catch(() => {});
  }, []);

  const passwordStrength =
    !newPassword
      ? ''
      : newPassword.length < 8
      ? 'Weak (minimum 8 characters)'
      : newPassword.length >= 12 && /[A-Z]/.test(newPassword) && /\d/.test(newPassword)
      ? 'Strong'
      : 'Moderate';

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    if (newPassword && newPassword !== confirmPassword) {
      const msg = 'New passwords do not match.';
      setProfileFeedback({ type: 'error', text: msg });
      showToast({ type: 'error', key: 'user-pwd-mismatch', message: msg });
      return;
    }
    setProfileConfirmOpen(true);
  };

  const executeProfileSave = async () => {
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim() || undefined,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg = 'Profile settings updated.';
      setProfileFeedback({ type: 'success', text: msg });
      showToast({ type: 'success', key: 'user-settings-saved', message: msg });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save settings.';
      setProfileFeedback({ type: 'error', text: msg });
      showToast({
        type: 'error',
        key: 'user-settings-err',
        message: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportChatsMarkdown = async () => {
    try {
      const chats = await serverApi.chats.list();
      const lines = ['# Nothi AI — Exported Chats', `Account: ${user?.email || ''}`, ''];
      for (const c of chats) {
        lines.push(`## ${c.title || 'Untitled Inquiry'}`);
        lines.push(`Updated: ${new Date(c.updatedAt).toLocaleString()}`);
        try {
          const full = await serverApi.chats.get(c.id);
          for (const m of full.messages || []) {
            lines.push(`- **${m.role === 'user' ? 'You' : 'Nothi AI'}**: ${m.content}`);
          }
        } catch {
          lines.push('- *(Messages unavailable)*');
        }
        lines.push('');
      }
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nothi-ai-chats-${new Date().toISOString().slice(0, 10)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast({ type: 'success', key: 'chat-export-md', message: 'Chats exported as Markdown (.md).' });
    } catch {
      showToast({ type: 'error', key: 'chat-export-err', message: 'Could not export chats.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-green-deep">Settings & Profile</h1>
        <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
          Manage your profile, password, theme, language, and chat data.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSave} className="p-6 rounded-xl border border-border bg-paper-light space-y-4">
          <h2 className="font-heading text-lg font-bold text-ink border-b border-border pb-2">Profile & Password</h2>
          <FormField label="Display Name" htmlFor="usr-name">
            <input
              id="usr-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm text-ink"
            />
          </FormField>
          <FormField label="Email" htmlFor="usr-email">
            <input
              id="usr-email"
              type="text"
              value={email}
              disabled
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper-dark text-sm font-mono text-ink-muted"
            />
          </FormField>

          <div className="pt-2 border-t border-border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-sans font-semibold text-ink">Change Password</span>
              <button
                type="button"
                onClick={() => setShowPasswords((p) => !p)}
                className="text-xs font-sans text-green-deep hover:underline cursor-pointer"
              >
                {showPasswords ? 'Hide' : 'Show'}
              </button>
            </div>
            <FormField label="Current Password" htmlFor="usr-cur-pwd">
              <input
                id="usr-cur-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm"
              />
            </FormField>
            <FormField label="New Password" htmlFor="usr-new-pwd" hint={passwordStrength}>
              <input
                id="usr-new-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm"
              />
            </FormField>
            <FormField label="Confirm New Password" htmlFor="usr-conf-pwd">
              <input
                id="usr-conf-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm"
              />
            </FormField>
          </div>

          {profileFeedback && (
            <div
              role="status"
              className={`px-3.5 py-2.5 rounded-lg text-xs font-sans border ${
                profileFeedback.type === 'success'
                  ? 'bg-green-deep/10 border-green-deep/30 text-green-deep'
                  : 'bg-vermillion/10 border-vermillion/30 text-vermillion'
              }`}
            >
              {profileFeedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-xs font-sans font-semibold cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <div className="space-y-6">
          <div className="p-6 rounded-xl border border-border bg-paper-light space-y-4">
            <h2 className="font-heading text-lg font-bold text-ink border-b border-border pb-2">Appearance & Notifications</h2>
            <div className="space-y-2">
              <span className="block text-xs font-sans font-semibold text-ink">Theme</span>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'light', label: 'Light' },
                  { id: 'dark', label: 'Dark' },
                ] as Array<{ id: WorkspaceTheme; label: string }>).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    className={`py-2 px-3 rounded-lg border text-xs font-sans font-semibold cursor-pointer min-h-[44px] ${
                      theme === t.id ? 'bg-green-deep text-paper border-green-deep' : 'bg-paper text-ink border-border'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-sans font-semibold text-ink">Language</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`py-2 px-3 rounded-lg border text-xs font-sans font-semibold cursor-pointer min-h-[44px] ${
                    lang === 'en' ? 'bg-green-deep text-paper border-green-deep' : 'bg-paper text-ink border-border'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`py-2 px-3 rounded-lg border text-xs font-sans font-semibold cursor-pointer min-h-[44px] ${
                    lang === 'bn' ? 'bg-green-deep text-paper border-green-deep' : 'bg-paper text-ink border-border'
                  }`}
                >
                  বাংলা
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-sans cursor-pointer pt-1">
              <input type="checkbox" checked={emailAlerts} onChange={(e) => setEmailAlerts(e.target.checked)} />
              <span>Email me quota and plan status updates</span>
            </label>
          </div>

          {/* Sessions & Data Controls */}
          <div className="p-6 rounded-xl border border-border bg-paper-light space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-ink">Sessions & Chat Data</h2>
              {sessions.length > 1 && (
                <button
                  type="button"
                  onClick={async () => {
                    for (const s of sessions.filter((x) => !x.current)) {
                      await apiRequest(`/api/auth/sessions/${s.id}`, { method: 'DELETE' }).catch(() => {});
                    }
                    setSessions((prev) => prev.filter((x) => x.current));
                    showToast({ type: 'success', key: 'user-revoked', message: 'Other active sessions signed out.' });
                  }}
                  className="text-xs font-sans font-semibold text-vermillion hover:underline cursor-pointer"
                >
                  Sign out other sessions
                </button>
              )}
            </div>
            <p className="text-xs font-sans text-ink-muted">
              Active sessions: {Math.max(1, sessions.length)}
            </p>
            {sessions.length > 0 && (
              <ul className="space-y-2">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-border bg-paper text-xs font-sans"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-ink truncate block">
                        {s.id.slice(0, 8)}… {s.current ? '(Current)' : ''}
                      </span>
                      {s.createdAt && (
                        <span className="text-[11px] text-ink-muted">
                          Started {new Date(s.createdAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevokeSessionTarget(s)}
                      className="px-2.5 py-1 rounded border border-vermillion/40 text-vermillion hover:bg-vermillion/10 font-semibold cursor-pointer shrink-0"
                    >
                      {s.current ? 'Logout' : 'Revoke'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportChatsMarkdown}
                className="px-3.5 py-2 rounded-lg border border-border bg-paper text-xs font-sans font-semibold text-ink hover:bg-paper-dark cursor-pointer min-h-[44px]"
              >
                Export My Chats (.md)
              </button>
              <button
                type="button"
                onClick={() => setClearConfirmOpen(true)}
                className="px-3.5 py-2 rounded-lg border border-vermillion/40 text-xs font-sans font-semibold text-vermillion hover:bg-vermillion/10 cursor-pointer min-h-[44px]"
              >
                Clear Chat History
              </button>
              <button
                type="button"
                onClick={() => setDeleteReqOpen(true)}
                className="px-3.5 py-2 rounded-lg border border-vermillion/40 text-xs font-sans font-semibold text-vermillion hover:bg-vermillion/10 cursor-pointer min-h-[44px]"
              >
                Request Account Deletion
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={profileConfirmOpen}
        title="Save Profile Changes?"
        description="Are you sure you want to update your display name or password?"
        confirmLabel="Yes, Save Changes"
        loading={saving}
        onConfirm={async () => {
          await executeProfileSave();
          setProfileConfirmOpen(false);
        }}
        onCancel={() => setProfileConfirmOpen(false)}
      />

      <ConfirmDialog
        open={!!revokeSessionTarget}
        title={revokeSessionTarget?.current ? 'Log Out Current Session?' : 'Revoke Active Session?'}
        description="Are you sure you want to sign out this session?"
        confirmLabel="Yes, Sign Out"
        destructive
        onConfirm={async () => {
          if (!revokeSessionTarget) return;
          const s = revokeSessionTarget;
          await apiRequest(`/api/auth/sessions/${s.id}`, { method: 'DELETE' }).catch(() => {});
          setRevokeSessionTarget(null);
          if (s.current && typeof window !== 'undefined') {
            window.location.replace('/');
            return;
          }
          setSessions((prev) => prev.filter((x) => x.id !== s.id));
          showToast({ type: 'success', key: `rev-${s.id}`, message: 'Session revoked.' });
        }}
        onCancel={() => setRevokeSessionTarget(null)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear All Chat History?"
        description="Are you sure you want to permanently delete all of your chat sessions from both your account and browser? This cannot be undone."
        confirmLabel="Yes, Clear All Chats"
        destructive
        loading={clearingChats}
        onConfirm={async () => {
          setClearingChats(true);
          try {
            const chats = await serverApi.chats.list();
            await Promise.all(chats.map((c) => serverApi.chats.delete(c.id).catch(() => {})));
            clearChatCaches();
            setClearConfirmOpen(false);
            showToast({ type: 'success', key: 'clear-chats', message: 'All chat history cleared.' });
          } catch {
            showToast({ type: 'error', key: 'clear-chats-err', message: 'Could not clear all chats.' });
          } finally {
            setClearingChats(false);
          }
        }}
        onCancel={() => setClearConfirmOpen(false)}
      />

      <ConfirmDialog
        open={deleteReqOpen}
        title="Request Account Deletion?"
        description={
          <div className="space-y-3">
            <p>
              Are you sure you want to request permanent deletion of your account? An administrator must review and approve your request.
            </p>
            <div className="space-y-1.5">
              <label htmlFor="delete-account-reason" className="block text-xs font-sans font-semibold text-ink">
                Reason for Account Deletion <span className="text-ink-muted font-normal">(min 10 characters)</span>
              </label>
              <textarea
                id="delete-account-reason"
                rows={2}
                maxLength={500}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Please explain why you want to delete your account..."
                className="w-full px-3 py-2 rounded-lg border border-border bg-paper-light text-xs font-sans text-ink"
              />
            </div>
          </div>
        }
        confirmLabel="Yes, Submit Request"
        destructive
        loading={submittingDelete}
        onConfirm={async () => {
          const trimmed = deleteReason.trim();
          if (trimmed.length < 10) {
            showToast({
              type: 'error',
              key: 'del-req-val',
              message: 'Please enter a reason of at least 10 characters.',
            });
            return;
          }
          setSubmittingDelete(true);
          try {
            const res = await serverApi.user.requestAccountDeletion(trimmed);
            setDeleteReason('');
            setDeleteReqOpen(false);
            showToast({ type: 'info', key: 'del-req', message: res.message });
          } catch (err: unknown) {
            showToast({
              type: 'error',
              key: 'del-req-err',
              message: err instanceof Error ? err.message : 'Could not submit deletion request.',
            });
          } finally {
            setSubmittingDelete(false);
          }
        }}
        onCancel={() => setDeleteReqOpen(false)}
      />
    </div>
  );
}
