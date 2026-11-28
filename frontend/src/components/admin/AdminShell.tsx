'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, getStoredUser } from '@/lib/auth';
import { resolveAdminGuard } from '@/lib/role';
import { AppNavbar } from '@/components/AppNavbar';
import { SignInModal } from '@/components/auth/SignInModal';

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const ADMIN_SECTIONS = [
  { href: '/admin', label: 'Overview', exact: true },
  { href: '/admin/requests', label: 'User Requests' },
  { href: '/admin/users', label: 'Users & Trials' },
  { href: '/admin/plans', label: 'Plans & Pricing' },
  { href: '/admin/knowledge-base', label: 'Property Law Database' },
  { href: '/admin/policies', label: 'Policies' },
  { href: '/admin/logs', label: 'Audit Logs' },
  { href: '/admin/settings', label: 'System Limits' },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, signOut } = useAuth();
  const mounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  const [signInOpen, setSignInOpen] = useState(false);

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && !getStoredUser()) {
        router.replace('/');
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [router]);

  const guardDecision = resolveAdminGuard({ mounted, isLoading, user });

  if (guardDecision === 'loading') {
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <div className="h-[58px] border-b border-border/80 bg-[#FAF7F2]" />
        <div className="flex-1 p-6 max-w-[1400px] w-full mx-auto space-y-4">
          <div className="h-10 bg-paper-dark/60 rounded animate-pulse w-1/3" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-paper-light border border-border rounded-xl animate-pulse" />
            ))}
          </div>
        </div>
        <div className="hidden" aria-hidden="true">
          {children}
        </div>
      </div>
    );
  }

  if (guardDecision === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-2xl bg-paper-light border border-border shadow-lg space-y-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-brass/40 bg-brass/10 text-ink text-xs font-mono font-medium">
            ADMIN PORTAL
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink">Administrator Access</h1>
          <p className="text-sm font-sans text-ink-muted leading-relaxed">
            Sign in with a server-authenticated administrator account to access the Nothi AI admin portal.
          </p>
          <div className="flex flex-col gap-2 pt-2">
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

  if (guardDecision === 'forbidden') {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-2xl bg-paper-light border border-vermillion/40 shadow-lg space-y-4">
          <h1 className="font-heading text-2xl font-bold text-vermillion">You do not have access</h1>
          <p className="text-sm font-sans text-ink-muted leading-relaxed">
            This area is restricted to server-authenticated administrators (<code className="text-xs bg-paper-dark px-1.5 py-0.5 rounded font-mono">role: &quot;admin&quot;</code>).
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Link
              href="/chat"
              className="w-full py-2.5 px-4 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-sm font-sans font-semibold"
            >
              Go to Chat
            </Link>
            <Link
              href="/dashboard"
              className="w-full py-2.5 px-4 rounded-lg border border-border text-ink hover:bg-paper-dark text-sm font-sans font-medium"
            >
              Go to User Dashboard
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
    <div className="min-h-screen bg-paper flex flex-col text-ink overflow-x-hidden">
      <AppNavbar />
      <div className="border-b border-border bg-paper-light">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto">
          <span className="px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-brass/15 text-ink border border-brass/35 shrink-0 mr-2">
            Admin Console
          </span>
          {ADMIN_SECTIONS.map((sec) => {
            const active = sec.exact ? pathname === sec.href : pathname.startsWith(sec.href);
            return (
              <Link
                key={sec.href}
                href={sec.href}
                className={`px-3 py-3 text-xs font-sans whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-green-deep text-green-deep font-semibold'
                    : 'border-transparent text-ink-muted hover:text-ink hover:border-border'
                }`}
              >
                {sec.label}
              </Link>
            );
          })}
        </div>
      </div>
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto min-w-0">{children}</main>
    </div>
  );
}

