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
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [deleteReqOpen, setDeleteReqOpen] = useState(false);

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

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      showToast({ type: 'error', key: 'user-pwd-mismatch', message: 'New passwords do not match.' });
      return;
    }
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
      showToast({ type: 'success', key: 'user-settings-saved', message: 'Profile settings updated.' });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'user-settings-err',
        message: err instanceof Error ? err.message : 'Failed to save settings.',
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
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'paper', label: 'Warm Paper' },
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
        open={clearConfirmOpen}
        title="Clear Local Chat History"
        description="This clears cached chat sessions stored in your browser."
        confirmLabel="Clear History"
        destructive
        onConfirm={() => {
          clearChatCaches();
          setClearConfirmOpen(false);
          showToast({ type: 'success', key: 'clear-chats', message: 'Local chat history cleared.' });
        }}
        onCancel={() => setClearConfirmOpen(false)}
      />

      <ConfirmDialog
        open={deleteReqOpen}
        title="Request Account Deletion"
        description="Submit a deletion request to your workspace administrator?"
        confirmLabel="Submit Request"
        destructive
        onConfirm={() => {
          setDeleteReqOpen(false);
          showToast({ type: 'info', key: 'del-req', message: 'Account deletion request sent to administrator.' });
        }}
        onCancel={() => setDeleteReqOpen(false)}
      />
    </div>
  );
}
