'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth, getStoredUser, setStoredUser } from '@/lib/auth';
import { resolveAdminGuard, getRole } from '@/lib/role';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { SignInModal } from '@/components/auth/SignInModal';

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isLoading, signOut } = useAuth();
  const mounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  const [signInOpen, setSignInOpen] = useState(false);
  const isDevOverrideActive = typeof window !== 'undefined' && localStorage.getItem('nothi_dev_admin_override') === 'true';

  // Block Back-button access from bfcache after logout
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && !getStoredUser()) {
        router.replace('/');
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [router]);

  const handleLogout = async () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('nothi_dev_admin_override');
    }
    await signOut();
    if (typeof window !== 'undefined') {
      window.location.replace('/');
    }
  };

  const handleActivateDemoAdmin = () => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('nothi_dev_admin_override', 'true');
    const existing = getStoredUser();
    if (existing) {
      setStoredUser({ ...existing, role: 'admin', plan: 'pro' });
    } else {
      setStoredUser({
        id: 'local-admin-preview',
        name: 'Chamber Administrator',
        email: 'admin@nothiai.local',
        chamber: 'Chamber Administrator',
        plan: 'pro',
        role: 'admin',
      });
    }
    window.location.reload();
  };

  const handleDeactivateDemoAdmin = () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('nothi_dev_admin_override');
    const existing = getStoredUser();
    if (existing) {
      setStoredUser({ ...existing, role: 'user', plan: 'basic' });
    }
    window.location.reload();
  };

  const guardDecision = resolveAdminGuard({ mounted, isLoading, user });

  if (guardDecision === 'loading') {
    return (
      <div className="min-h-screen bg-paper flex flex-col lg:flex-row">
        <div className="hidden lg:block w-64 bg-[#181c20] p-4 space-y-4">
          <div className="h-7 bg-[#252b31] rounded animate-pulse w-3/4" />
          <div className="h-10 bg-[#252b31] rounded animate-pulse" />
          <div className="h-10 bg-[#252b31] rounded animate-pulse" />
          <div className="h-10 bg-[#252b31] rounded animate-pulse" />
        </div>
        <div className="flex-1 p-6 space-y-4">
          <div className="h-10 bg-paper-dark/60 rounded animate-pulse w-1/3" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-paper-light border border-border rounded-xl animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Logged-out guard -> prompt login or enter as demo admin
  if (guardDecision === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-2xl bg-paper-light border border-border shadow-lg space-y-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-brass/40 bg-brass/10 text-ink text-xs font-mono font-medium">
            ADMIN PORTAL
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink">Administrator Access</h1>
          <p className="text-sm font-sans text-ink-muted leading-relaxed">
            Sign in with an administrator account or enter in Demo Admin mode to inspect and test all features.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={handleActivateDemoAdmin}
              className="w-full py-2.5 px-4 rounded-lg bg-[#181c20] hover:bg-[#252b31] text-[#f5f0e8] text-sm font-sans font-semibold cursor-pointer min-h-[44px] shadow-sm flex items-center justify-center gap-2"
            >
              <span>Enter Admin Panel (Demo Admin)</span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-brass/30 text-brass">Quick Access</span>
            </button>
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-sm font-sans font-semibold cursor-pointer min-h-[44px]"
            >
              Sign In with Account
            </button>
            <Link
              href="/"
              className="w-full py-2.5 px-4 rounded-lg border border-border text-ink hover:bg-paper-dark text-sm font-sans font-medium text-center"
            >
              Return to Landing Page
            </Link>
          </div>
          <SignInModal isOpen={signInOpen} onClose={() => setSignInOpen(false)} />
        </div>
      </div>
    );
  }

  // Non-admin role guard -> plain "You do not have access" screen with instant demo switch
  if (guardDecision === 'forbidden') {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-2xl bg-paper-light border border-vermillion/40 shadow-lg space-y-4">
          <h1 className="font-heading text-2xl font-bold text-vermillion">You do not have access</h1>
          <p className="text-sm font-sans text-ink-muted leading-relaxed">
            This area is restricted to administrators. Your backend account does not currently have the <code className="text-xs bg-paper-dark px-1.5 py-0.5 rounded font-mono">role: &quot;admin&quot;</code> permission.
          </p>
          {process.env.NODE_ENV === 'development' && user && (
            <div className="p-3 rounded-lg border border-brass/50 bg-brass/10 text-left text-xs font-mono text-ink">
              Dev info: API returned role=&quot;{getRole(user) || 'none'}&quot; for {user.email}.
            </div>
          )}
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={handleActivateDemoAdmin}
              className="w-full py-2.5 px-4 rounded-lg bg-[#181c20] hover:bg-[#252b31] text-[#f5f0e8] text-sm font-sans font-semibold cursor-pointer min-h-[44px] shadow-sm flex items-center justify-center gap-2"
            >
              <span>Switch to Admin Role (Demo Mode)</span>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-brass/30 text-brass">Dev Test</span>
            </button>
            <Link
              href="/chat"
              className="w-full py-2.5 px-4 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-sm font-sans font-semibold"
            >
              Go to Chat
            </Link>
            <Link
              href="/dashboard/pricing"
              className="w-full py-2.5 px-4 rounded-lg border border-border text-ink hover:bg-paper-dark text-sm font-sans font-medium"
            >
              Go to User Plans
            </Link>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                setSignInOpen(true);
              }}
              className="w-full py-2.5 px-4 rounded-lg border border-border text-ink-muted hover:text-ink hover:bg-paper-dark text-xs font-sans font-medium cursor-pointer min-h-[44px]"
            >
              Sign in with a different account
            </button>
          </div>
          <SignInModal isOpen={signInOpen} onClose={() => setSignInOpen(false)} />
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-paper flex flex-col lg:flex-row text-ink">
      <AdminSidebar userName={user.name} userEmail={user.email} onLogout={handleLogout} />
      <div className="flex-1 min-w-0 flex flex-col">
        {isDevOverrideActive && (
          <div className="bg-[#181c20] text-brass text-xs px-4 py-2 border-b border-brass/30 flex items-center justify-between gap-4 font-mono">
            <span>🛡️ Demo Admin Mode Active: You have full access to inspect and test all admin panels.</span>
            <button
              type="button"
              onClick={handleDeactivateDemoAdmin}
              className="px-2 py-0.5 rounded border border-brass/40 text-[11px] hover:bg-brass/20 text-[#f5f0e8] cursor-pointer"
            >
              Switch back to User
            </button>
          </div>
        )}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
