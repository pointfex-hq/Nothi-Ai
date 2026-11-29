'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLang } from '@/lib/lang';
import { useAuth } from '@/lib/auth';
import { NotificationBell } from '@/components/ui/NotificationBell';

interface UserSidebarProps {
  userName?: string;
  userEmail?: string;
  onLogout: () => void;
}

function formatPlanLabel(plan?: string, trialStatus?: string, role?: string): string {
  if (role === 'admin') return 'Pro';
  if (plan === 'pro') return 'Pro';
  if (plan === 'plus') return 'Plus';
  if (plan === 'basic') return 'Basic';
  if (trialStatus === 'approved') return 'Trial';
  return 'Free';
}

export function UserSidebar({ userName, userEmail, onLogout }: UserSidebarProps) {
  const pathname = usePathname();
  const { lang } = useLang();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const planLabel = formatPlanLabel(user?.plan, user?.trialStatus, user?.role);
  const isUnlimited = user?.role === 'admin' || user?.plan === 'pro';
  const remainingText = isUnlimited ? 'Unlimited' : `${user?.remainingMessages ?? 0}`;

  const linkClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-sans transition-colors duration-150 min-h-[44px] ${
      active
        ? 'bg-green-deep/10 text-green-deep border-l-2 border-green-deep font-semibold'
        : 'text-ink-muted hover:text-ink hover:bg-paper-dark/60'
    }`;

  const sidebarBody = (
    <div className="flex flex-col h-full justify-between p-4 pb-16 bg-paper-light border-r border-border text-ink">
      <div className="space-y-5 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
          <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="font-heading text-lg font-bold text-green-deep truncate">
            Nothi AI
          </Link>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-paper-dark border border-border text-[10px] font-mono text-ink-muted">
              v1.2.0
            </span>
            <NotificationBell variant="light" />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-2 rounded-lg text-ink-muted hover:text-ink cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Close navigation"
          >
            ✕
          </button>
        </div>

        <nav aria-label="User navigation" className="space-y-1">
          <Link href="/dashboard" onClick={() => setMobileOpen(false)} className={linkClass(pathname === '/dashboard')}>
            <span>{lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}</span>
          </Link>

          <Link href="/chat" onClick={() => setMobileOpen(false)} className={linkClass(pathname === '/chat')}>
            <span>{lang === 'bn' ? 'চ্যাট' : 'Chat'}</span>
          </Link>

          <Link
            href="/dashboard/pricing"
            onClick={() => setMobileOpen(false)}
            className={linkClass(pathname.startsWith('/dashboard/pricing'))}
          >
            <span>{lang === 'bn' ? 'প্রাইসিং ও প্ল্যান' : 'Pricing & Plans'}</span>
          </Link>

          <Link
            href="/dashboard/settings"
            onClick={() => setMobileOpen(false)}
            className={linkClass(pathname.startsWith('/dashboard/settings'))}
          >
            <span>{lang === 'bn' ? 'সেটিংস' : 'Settings'}</span>
          </Link>

          {user?.role === 'admin' && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className={linkClass(pathname.startsWith('/admin'))}
            >
              <span>{lang === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Panel'}</span>
            </Link>
          )}
        </nav>

        {/* Persistent Status Pill: Plan, Remaining Messages & Version */}
        <div className="p-3 rounded-xl bg-paper border border-border space-y-2 text-xs font-sans">
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted font-medium">Active Plan</span>
            <span className="px-2 py-0.5 rounded-full bg-green-deep/10 text-green-deep font-semibold">
              {planLabel}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted font-medium">Remaining</span>
            <span className="font-mono font-semibold text-ink">{remainingText} msgs</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-[11px] text-ink-muted">
            <span>Version</span>
            <span className="font-mono">v1.2.0</span>
          </div>
        </div>
      </div>

      {/* Footer: User Info + Single Logout */}
      <div className="pt-4 border-t border-border space-y-3 shrink-0">
        <div className="px-2 min-w-0">
          <p className="text-xs font-sans font-semibold text-ink truncate">{userName || 'Advocate'}</p>
          <p className="text-xs font-mono text-ink-muted truncate" title={userEmail}>
            {userEmail}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onLogout();
          }}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-sans font-semibold text-vermillion hover:bg-vermillion/10 transition-colors duration-150 cursor-pointer min-h-[44px]"
        >
          <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden flex items-center justify-between px-4 py-2.5 bg-paper-light border-b border-border">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-paper text-xs font-sans font-semibold text-ink cursor-pointer min-h-[44px]"
          aria-label="Open menu"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span>Menu</span>
        </button>
        <Link href="/chat" className="text-xs font-sans font-semibold text-green-deep">
          Open Chat
        </Link>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 lg:hidden" onClick={() => setMobileOpen(false)}>
          <aside className="w-72 h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarBody}
          </aside>
        </div>
      )}

      <aside className="hidden lg:block w-64 shrink-0">
        <div className="sticky top-0 h-screen">{sidebarBody}</div>
      </aside>
    </>
  );
}
