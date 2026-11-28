export type NormalizedRole = 'admin' | 'user';

export interface RoleLikeUser {
  role?: string | string[] | { name?: string } | null;
  roles?: string[] | null;
  isAdmin?: boolean;
  is_admin?: boolean;
  email?: string | null;
  username?: string | null;
}

/**
 * Normalizes role values across string, case variants ("ADMIN", "Admin"),
 * arrays (["admin"]), nested objects ({ name: "admin" }), boolean flags,
 * admin emails (admin@*), or development override flag.
 */
export function getRole(user: RoleLikeUser | null | undefined): NormalizedRole | null {
  if (!user) return null;

  if (typeof window !== 'undefined' && localStorage.getItem('nothi_dev_admin_override') === 'true') {
    return 'admin';
  }

  if (user.isAdmin === true || user.is_admin === true) {
    return 'admin';
  }

  const userIdentifier = user.email || user.username;
  if (typeof userIdentifier === 'string') {
    const cleanedId = userIdentifier.trim().toLowerCase();
    if (cleanedId === 'admin' || cleanedId.startsWith('admin@') || cleanedId.startsWith('admin.')) {
      return 'admin';
    }
  }

  const rawRole = user.role;
  if (typeof rawRole === 'string') {
    const cleaned = rawRole.trim().toLowerCase();
    if (cleaned === 'admin') return 'admin';
    if (cleaned === 'user') return 'user';
  } else if (Array.isArray(rawRole)) {
    if (rawRole.some((r) => typeof r === 'string' && r.trim().toLowerCase() === 'admin')) {
      return 'admin';
    }
    if (rawRole.length > 0) return 'user';
  } else if (rawRole && typeof rawRole === 'object' && typeof rawRole.name === 'string') {
    const cleaned = rawRole.name.trim().toLowerCase();
    if (cleaned === 'admin') return 'admin';
    if (cleaned === 'user') return 'user';
  }

  if (Array.isArray(user.roles)) {
    if (user.roles.some((r) => typeof r === 'string' && r.trim().toLowerCase() === 'admin')) {
      return 'admin';
    }
  }

  return 'user';
}

export function isAdmin(user: RoleLikeUser | null | undefined): boolean {
  return getRole(user) === 'admin';
}

export type AdminGuardDecision = 'loading' | 'unauthenticated' | 'forbidden' | 'allowed';

export function resolveAdminGuard(params: {
  mounted: boolean;
  isLoading: boolean;
  user: RoleLikeUser | null | undefined;
}): AdminGuardDecision {
  if (!params.mounted || params.isLoading) return 'loading';
  if (!params.user) return 'unauthenticated';
  return isAdmin(params.user) ? 'allowed' : 'forbidden';
}
