export const AUDIT_ACTION_LABELS: Record<string, string> = {
  USER_LOGIN: 'Signed In',
  GOOGLE_LOGIN: 'Signed In with Google',
  USER_REGISTERED: 'New Account Created',
  USER_LOGOUT: 'Signed Out',
  SESSION_CREATED: 'Session Started',
  SESSION_REVOKED: 'Session Signed Out',
  SESSION_EXPIRED: 'Session Expired',
  SESSION_REPLACED: 'Session Refreshed',
  TRIAL_REQUESTED: 'Free Trial Requested',
  TRIAL_APPROVED: 'Free Trial Approved',
  TRIAL_REJECTED: 'Free Trial Declined',
  PLAN_REQUESTED: 'Plan Upgrade Requested',
  PLAN_APPROVED: 'Plan Upgrade Approved',
  PLAN_REJECTED: 'Plan Upgrade Declined',
  USER_PLAN_UPDATED: 'Plan Updated',
  USER_QUOTA_UPDATED: 'Message Allowance Updated',
  USER_SUSPENDED: 'Account Suspended',
  USER_BANNED: 'Account Banned',
  USER_REACTIVATED: 'Account Reactivated',
  USER_DELETED: 'Account Removed',
  PLAN_CREATED: 'New Plan Created',
  PLAN_UPDATED: 'Plan Updated',
  SUPER_ADMIN_SEEDED: 'Primary Admin Initialized',
};

export function formatAuditAction(action: string): string {
  return (
    AUDIT_ACTION_LABELS[action] ||
    action
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function formatAuditDetails(details?: string | null, targetId?: string | null): string {
  if (!details) return targetId ? `Account ID: ${targetId}` : '—';
  const trimmed = details.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (typeof parsed.username === 'string' && parsed.username) {
        return `Account: ${parsed.username}`;
      }
      if (typeof parsed.email === 'string' && parsed.email) {
        return `Account: ${parsed.email}`;
      }
      return targetId ? `Account ID: ${targetId}` : 'Activity recorded';
    } catch {
      // fall through
    }
  }
  return details
    .replace(/\b\d{10,17}\b/g, (m) => `${m.slice(0, 2)}******${m.slice(-2)}`)
    .replace(/(password|token|secret)=[^&\s]+/gi, '$1=***');
}

