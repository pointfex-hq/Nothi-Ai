'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function UserDashboardRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/chat');
  }, [router]);

  return (
    <div className="py-12 text-center text-sm font-sans text-ink-muted">
      Redirecting to Chat...
    </div>
  );
}
