'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useLang } from '@/lib/lang';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { UserMenu } from '@/components/auth/UserMenu';
import { ConfirmDialog } from '@/components/ui/Primitives';

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

interface AppNavbarProps {
  onToggleLeftDrawer?: () => void;
  leftDrawerOpen?: boolean;
  leftDrawerLabel?: string;
}

function formatPlanLabel(plan?: string, trialStatus?: string, role?: string): string {
  if (role === 'admin') return 'Pro';
  if (plan === 'pro') return 'Pro';
  if (plan === 'plus') return 'Plus';
  if (plan === 'basic') return 'Basic';
  if (trialStatus === 'approved') return 'Trial';
  if (!plan || plan === 'free') return 'Free';
  return plan.charAt(0).toUpperCase() + plan.slice(1);
}

export function AppNavbar({
  onToggleLeftDrawer,
  leftDrawerOpen = false,
  leftDrawerLabel = 'Toggle sidebar',
}: AppNavbarProps) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { lang, setLang } = useLang();
  const mounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isAdminUser = user?.role === 'admin';
  const isUnlimited = isAdminUser || user?.plan === 'pro';
  const planLabel = formatPlanLabel(user?.plan, user?.trialStatus, user?.role);
  const remainingText = isUnlimited ? 'Unlimited' : `${user?.remainingMessages ?? 0} left`;

  const navItems = [
    { href: '/dashboard', label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', active: pathname === '/dashboard' },
    { href: '/chat', label: lang === 'bn' ? 'চ্যাট' : 'Chat', active: pathname === '/chat' },
    {
      href: '/dashboard/pricing',
      label: lang === 'bn' ? 'প্ল্যান ও প্রাইসিং' : 'Plans',
      active: pathname.startsWith('/dashboard/pricing'),
    },
    {
      href: '/dashboard/settings',
      label: lang === 'bn' ? 'সেটিংস' : 'Settings',
      active: pathname.startsWith('/dashboard/settings'),
    },
    ...(isAdminUser
      ? [{ href: '/admin', label: lang === 'bn' ? 'অ্যাডমিন' : 'Admin', active: pathname.startsWith('/admin') }]
      : []),
  ];

  const handleLogout = async () => {
    setLoggingOut(true);
    setMobileOpen(false);
    await signOut();
    setLoggingOut(false);
    setLogoutConfirmOpen(false);
    if (typeof window !== 'undefined') {
      window.location.replace('/');
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-paper-light/95 backdrop-blur-xs text-ink shrink-0">
      <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-3 max-w-[1600px] mx-auto">
        {/* Left: Optional chat drawer toggle + Brand + Version */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          {onToggleLeftDrawer && (
            <button
              type="button"
              onClick={onToggleLeftDrawer}
              className="p-2 rounded-lg border border-border bg-paper text-ink hover:bg-paper-dark transition-colors cursor-pointer"
              aria-label={leftDrawerLabel}
              aria-expanded={leftDrawerOpen}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}
          <Link href="/dashboard" className="flex items-center gap-2 no-underline shrink-0 group">
            <span className="w-7 h-7 rounded-lg bg-green-deep text-paper font-heading text-sm font-bold flex items-center justify-center shadow-2xs">
              ন
            </span>
            <span className="font-heading text-lg font-bold text-green-deep tracking-tight group-hover:text-green-mid transition-colors">
              Nothi AI
            </span>
          </Link>
          <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-paper-dark/80 border border-border text-[10px] font-mono text-ink-muted">
            v1.2.0
          </span>
        </div>

        {/* Center: Unified Primary Navigation (Desktop) */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1 bg-paper-dark/40 p-1 rounded-xl border border-border/60">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-sans whitespace-nowrap transition-all ${
                item.active
                  ? 'bg-paper text-green-deep font-semibold shadow-2xs border border-border/80'
                  : 'text-ink-muted hover:text-ink hover:bg-paper/60 font-medium'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Right: Plan & Remaining Pill, Lang, NotificationBell, Account, Mobile Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {mounted && user && (
            <Link
              href="/dashboard/pricing"
              className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-paper hover:bg-paper-dark/60 text-xs font-sans text-ink whitespace-nowrap transition-colors"
              title="Active plan and remaining message allowance"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-green-deep" />
              <span className="font-semibold text-green-deep">{planLabel}</span>
              <span className="text-border">•</span>
              <span className="font-mono text-ink-muted">{remainingText}</span>
            </Link>
          )}

          {/* Language Toggle */}
          <div
            role="radiogroup"
            aria-label="Select interface language"
            className="hidden sm:inline-flex p-0.5 rounded-lg border border-border bg-paper shrink-0"
          >
            <button
              type="button"
              role="radio"
              aria-checked={lang === 'en'}
              onClick={() => setLang('en')}
              className={`px-2 py-1 rounded-md text-[11px] font-sans transition-all cursor-pointer ${
                lang === 'en' ? 'bg-green-deep text-paper font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={lang === 'bn'}
              onClick={() => setLang('bn')}
              className={`px-2 py-1 rounded-md text-[11px] font-bangla transition-all cursor-pointer ${
                lang === 'bn' ? 'bg-green-deep text-paper font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              বাং
            </button>
          </div>

          {mounted && user && <NotificationBell variant="light" />}
          {mounted && user && <UserMenu />}

          {/* Mobile Menu Button (< md) */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg border border-border bg-paper text-ink hover:bg-paper-dark cursor-pointer"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {mobileOpen ? <path d="M18 6L6 18M6 6l12 12" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-paper-light px-4 py-3 space-y-3 shadow-lg">
          {mounted && user && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-paper border border-border text-xs font-sans">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-deep" />
                <span className="font-semibold text-green-deep">{planLabel}</span>
                <span className="text-ink-muted">•</span>
                <span className="font-mono text-ink">{remainingText}</span>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">v1.2.0</span>
            </div>
          )}

          <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-1.5">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2.5 rounded-lg text-xs font-sans text-center border ${
                  item.active
                    ? 'bg-green-deep text-paper border-green-deep font-semibold'
                    : 'bg-paper text-ink border-border hover:bg-paper-dark'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {mounted && user && (
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              className="w-full py-2 px-3 rounded-lg border border-vermillion/40 text-vermillion text-xs font-sans font-semibold hover:bg-vermillion/10 cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Sign Out?"
        description="Are you sure you want to sign out of your Nothi AI account?"
        confirmLabel="Yes, Sign Out"
        destructive
        loading={loggingOut}
        onConfirm={() => void handleLogout()}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </header>
  );
}
