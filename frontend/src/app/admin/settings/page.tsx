'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useAuth } from '@/lib/auth';
import { useLang } from '@/lib/lang';
import { apiRequest } from '@/lib/api';
import { useWorkspaceTheme, WorkspaceTheme } from '@/lib/workspacePrefs';
import { FormField, ConfirmDialog } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/ToastProvider';

interface ActiveSessionItem {
  id: string;
  createdAt?: number;
  expiresAt?: number;
  current?: boolean;
}

export default function AdminSettingsPage() {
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
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const [emailAlerts, setEmailAlerts] = useState(true);
  const [securityAlerts, setSecurityAlerts] = useState(true);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);

  useEffect(() => {
    apiRequest<{ sessions?: ActiveSessionItem[] } | ActiveSessionItem[]>('/api/auth/sessions')
      .then((res) => {
        const list = Array.isArray(res) ? res : res.sessions || [];
        setSessions(list);
      })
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

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      showToast({ type: 'error', key: 'pwd-mismatch', message: 'New passwords do not match.' });
      return;
    }
    setConfirmSaveOpen(true);
  };

  const executeSaveProfile = async () => {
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
      showToast({ type: 'success', key: 'admin-settings-saved', message: 'Settings saved.' });
    } catch (err: unknown) {
      showToast({
        type: 'error',
        key: 'admin-settings-err',
        message: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    const others = sessions.filter((s) => !s.current);
    for (const s of others) {
      await apiRequest(`/api/auth/sessions/${s.id}`, { method: 'DELETE' }).catch(() => {});
    }
    setSessions((prev) => prev.filter((s) => s.current));
    showToast({ type: 'success', key: 'sessions-revoked', message: 'Other active sessions signed out.' });
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-ink">Settings & Profile</h1>
        <p className="text-xs sm:text-sm font-sans text-ink-muted mt-1">
          Manage administrator profile, password, theme, language, and active sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="p-6 rounded-xl border border-border bg-paper-light space-y-4">
          <h2 className="font-heading text-lg font-bold text-ink border-b border-border pb-2">Profile & Password</h2>

          <FormField label="Display Name" htmlFor="adm-name">
            <input
              id="adm-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm text-ink"
            />
          </FormField>

          <FormField label="Email / Username" htmlFor="adm-email" hint="Primary identifier managed by Super Admin seed">
            <input
              id="adm-email"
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
            <FormField label="Current Password" htmlFor="adm-cur-pwd">
              <input
                id="adm-cur-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm"
              />
            </FormField>
            <FormField label="New Password" htmlFor="adm-new-pwd" hint={passwordStrength}>
              <input
                id="adm-new-pwd"
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-paper text-sm"
              />
            </FormField>
            <FormField label="Confirm New Password" htmlFor="adm-conf-pwd">
              <input
                id="adm-conf-pwd"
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
            className="px-5 py-2.5 rounded-lg bg-[#181c20] text-[#f5f0e8] text-xs font-sans font-semibold cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="space-y-6">
          <div className="p-6 rounded-xl border border-border bg-paper-light space-y-4">
            <h2 className="font-heading text-lg font-bold text-ink border-b border-border pb-2">Preferences</h2>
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
                      theme === t.id ? 'bg-[#181c20] text-[#f5f0e8] border-[#181c20]' : 'bg-paper text-ink border-border'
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
                    lang === 'en' ? 'bg-[#181c20] text-[#f5f0e8] border-[#181c20]' : 'bg-paper text-ink border-border'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`py-2 px-3 rounded-lg border text-xs font-sans font-semibold cursor-pointer min-h-[44px] ${
                    lang === 'bn' ? 'bg-[#181c20] text-[#f5f0e8] border-[#181c20]' : 'bg-paper text-ink border-border'
                  }`}
                >
                  বাংলা
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-border space-y-2 text-xs font-sans">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={emailAlerts} onChange={(e) => setEmailAlerts(e.target.checked)} />
                <span>System quota & error alerts</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={securityAlerts} onChange={(e) => setSecurityAlerts(e.target.checked)} />
                <span>Admin sign-in & suspension notifications</span>
              </label>
            </div>
          </div>

          <div className="p-6 rounded-xl border border-border bg-paper-light space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-ink">Active Sessions</h2>
              {sessions.length > 1 && (
                <button
                  type="button"
                  onClick={handleRevokeOtherSessions}
                  className="text-xs font-sans font-semibold text-vermillion hover:underline cursor-pointer"
                >
                  Sign out other sessions
                </button>
              )}
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs font-sans text-ink-muted">Current browser session active via httpOnly cookie.</p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div key={s.id} className="p-2.5 rounded-lg border border-border bg-paper flex items-center justify-between text-xs font-mono">
                    <span className="truncate max-w-[200px]">{s.id}</span>
                    <span className="text-green-deep font-sans font-semibold">{s.current ? 'Current' : 'Active'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Save Administrator Settings?"
        description="Are you sure you want to update your administrator profile or password?"
        confirmLabel="Yes, Save Changes"
        loading={saving}
        onConfirm={async () => {
          await executeSaveProfile();
          setConfirmSaveOpen(false);
        }}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </div>
  );
}
