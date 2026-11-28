'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth, getStoredUser } from '@/lib/auth';
import { UserSidebar } from '@/components/auth/UserSidebar';
import { SignInModal } from '@/components/auth/SignInModal';

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function UserDashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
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

  const handleLogout = async () => {
    await signOut();
    if (typeof window !== 'undefined') {
      window.location.replace('/');
    }
  };

  if (!mounted || isLoading) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6">
        <div className="text-sm font-sans text-ink-muted">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-2xl bg-paper-light border border-border shadow-lg space-y-4">
          <h1 className="font-heading text-2xl font-bold text-green-deep">Sign in required</h1>
          <p className="text-sm font-sans text-ink-muted">
            Sign in to view your plan, usage limits, and account settings.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-green-deep hover:bg-green-mid text-paper text-sm font-sans font-semibold cursor-pointer min-h-[44px]"
            >
              Sign In
            </button>
            <Link
              href="/"
              className="w-full py-2.5 px-4 rounded-lg border border-border text-ink hover:bg-paper-dark text-sm font-sans font-medium"
            >
              Return to Landing Page
            </Link>
          </div>
          <SignInModal isOpen={signInOpen} onClose={() => setSignInOpen(false)} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper flex flex-col lg:flex-row text-ink">
      <UserSidebar userName={user.name} userEmail={user.email} onLogout={handleLogout} />
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
