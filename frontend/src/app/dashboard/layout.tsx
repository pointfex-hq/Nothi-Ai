import React from 'react';
import { DashboardShell } from '@/components/auth/DashboardShell';

export const instant = false;

export default function UserDashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
