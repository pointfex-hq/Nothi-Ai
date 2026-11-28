'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLang } from '@/lib/lang';
import { NotificationBell } from '@/components/ui/NotificationBell';

interface AdminSidebarProps {
  userName?: string;
  userEmail?: string;
  onLogout: () => void;
}

export function AdminSidebar({ userName, userEmail, onLogout }: AdminSidebarProps) {
  const pathname = usePathname();
  const { lang } = useLang();
  const [mobileOpen, setMobileOpen] = useState(false);

  const governancePaths = [
    { href: '/admin/users', labelEn: 'Users', labelBn: 'ব্যবহারকারী' },
    { href: '/admin/knowledge-base', labelEn: 'Knowledge Base', labelBn: 'নলেজ বেস (RAG)' },
    { href: '/admin/plans', labelEn: 'Plans & Pricing', labelBn: 'প্ল্যান ও প্রাইসিং' },
    { href: '/admin/policies', labelEn: 'Policies', labelBn: 'নীতিমালা' },
  ];

  const isGovernanceActive = governancePaths.some((g) => pathname.startsWith(g.href));

  const linkClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-sans transition-colors duration-150 min-h-[44px] ${
      active
        ? 'bg-[#252b31] text-[#f5f0e8] border-l-2 border-[#c9a66b] font-semibold'
        : 'text-[#b8bec4] hover:text-[#f5f0e8] hover:bg-[#20262c]'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-4 pb-16 bg-[#181c20] text-[#f5f0e8] border-r border-[#2b3238]">
      <div className="space-y-5 overflow-y-auto">
        {/* Brand + Admin Tag + Version */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#2b3238]">
          <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 min-w-0">
            <span className="font-heading text-lg font-bold text-[#f5f0e8] truncate">Nothi AI</span>
            <span className="px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-[#c9a66b]/20 text-[#d4b483] border border-[#c9a66b]/40 shrink-0">
              Admin
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-[#252b31] border border-[#323940] text-[10px] font-mono text-[#b8bec4]">
              v1.2.0
            </span>
            <NotificationBell variant="dark" />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-2 rounded-lg text-[#b8bec4] hover:text-white cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label="Close admin navigation"
          >
            ✕
          </button>
        </div>

        {/* Exact Order: Dashboard, Chat, Control & Governance (sub-items), Logs, Settings & Profile */}
        <nav aria-label="Admin navigation" className="space-y-1">
          <Link href="/admin" onClick={() => setMobileOpen(false)} className={linkClass(pathname === '/admin')}>
            <span>{lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}</span>
          </Link>

          <Link href="/chat" onClick={() => setMobileOpen(false)} className={linkClass(pathname === '/chat')}>
            <span>{lang === 'bn' ? 'চ্যাট' : 'Chat'}</span>
          </Link>

          {/* Control & Governance Group */}
          <div className="pt-2 pb-1">
            <div
              className={`px-3 py-1.5 text-xs font-sans font-semibold ${
                isGovernanceActive ? 'text-[#d4b483]' : 'text-[#8c949c]'
              }`}
            >
              {lang === 'bn' ? 'নিয়ন্ত্রণ ও গভর্ন্যান্স' : 'Control & Governance'}
            </div>
            <div className="pl-3 space-y-0.5 border-l border-[#2b3238] ml-3">
              {governancePaths.map((sub) => (
                <Link
                  key={sub.href}
                  href={sub.href}
                  onClick={() => setMobileOpen(false)}
                  className={linkClass(pathname.startsWith(sub.href))}
                >
                  <span>{lang === 'bn' ? sub.labelBn : sub.labelEn}</span>
                </Link>
              ))}
            </div>
          </div>

          <Link href="/admin/logs" onClick={() => setMobileOpen(false)} className={linkClass(pathname.startsWith('/admin/logs'))}>
            <span>{lang === 'bn' ? 'লগস' : 'Logs'}</span>
          </Link>

          <Link href="/admin/settings" onClick={() => setMobileOpen(false)} className={linkClass(pathname.startsWith('/admin/settings'))}>
            <span>{lang === 'bn' ? 'সেটিংস ও প্রোফাইল' : 'Settings & Profile'}</span>
          </Link>

          <Link href="/dashboard/pricing" onClick={() => setMobileOpen(false)} className={linkClass(pathname.startsWith('/dashboard/pricing'))}>
            <span>{lang === 'bn' ? 'পাবলিক প্রাইসিং' : 'Pricing View'}</span>
          </Link>
        </nav>

        <div className="p-3 rounded-xl bg-[#20262c] border border-[#2b3238] space-y-1.5 text-xs font-sans">
          <div className="flex items-center justify-between">
            <span className="text-[#8c949c]">Plan</span>
            <span className="px-2 py-0.5 rounded-full bg-[#c9a66b]/20 text-[#d4b483] font-semibold">Pro</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#8c949c]">Remaining</span>
            <span className="font-mono text-[#f5f0e8]">Unlimited</span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-[#2b3238] text-[11px] text-[#8c949c]">
            <span>Version</span>
            <span className="font-mono">v1.2.0</span>
          </div>
        </div>
      </div>

      {/* Footer: Identity + Single Logout */}
      <div className="pt-4 border-t border-[#2b3238] space-y-3 shrink-0">
        <div className="px-2 min-w-0">
          <p className="text-xs font-sans font-semibold text-[#f5f0e8] truncate">{userName || 'Administrator'}</p>
          <p className="text-xs font-mono text-[#8c949c] truncate" title={userEmail}>
            {userEmail}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onLogout();
          }}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-sans font-semibold text-[#e8534a] hover:bg-[#e8534a]/10 transition-colors duration-150 cursor-pointer min-h-[44px]"
        >
          <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header Bar (<1024px) */}
      <div className="lg:hidden flex items-center justify-between px-4 py-2.5 bg-[#181c20] text-[#f5f0e8] border-b border-[#2b3238]">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#323940] bg-[#20262c] text-xs font-sans font-semibold text-[#f5f0e8] cursor-pointer min-h-[44px]"
          aria-label="Open admin navigation"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span>Menu</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="font-heading text-base font-bold">Nothi AI</span>
          <span className="px-2 py-0.5 rounded text-[11px] font-sans font-semibold bg-[#c9a66b]/20 text-[#d4b483]">
            Admin
          </span>
        </div>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside className="w-72 h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Sticky Sidebar (>=1024px) */}
      <aside className="hidden lg:block w-64 shrink-0">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>
    </>
  );
}
