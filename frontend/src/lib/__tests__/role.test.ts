import { describe, it, expect } from 'vitest';
import { getRole, isAdmin, resolveAdminGuard } from '@/lib/role';

describe('Role Normalization & Admin Guard', () => {
  it('normalizes string, case, array, object, and boolean role formats', () => {
    expect(getRole({ role: 'admin' })).toBe('admin');
    expect(getRole({ role: 'ADMIN' })).toBe('admin');
    expect(getRole({ role: 'Admin' })).toBe('admin');
    expect(getRole({ role: ['admin'] })).toBe('admin');
    expect(getRole({ role: { name: 'Admin' } })).toBe('admin');
    expect(getRole({ isAdmin: true })).toBe('admin');
    expect(getRole({ is_admin: true })).toBe('admin');

    expect(getRole({ role: 'user' })).toBe('user');
    expect(getRole({ role: undefined })).toBe('user');
    expect(getRole(null)).toBeNull();

    expect(isAdmin({ role: 'ADMIN' })).toBe(true);
    expect(isAdmin({ role: 'user' })).toBe(false);
    expect(isAdmin({ email: 'admin@nothiai.local', role: 'user' })).toBe(true);
    expect(isAdmin({ email: 'user@example.com', role: 'user' })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });

  it('resolves admin guard states without premature denial during loading', () => {
    expect(resolveAdminGuard({ mounted: false, isLoading: true, user: null })).toBe('loading');
    expect(resolveAdminGuard({ mounted: true, isLoading: true, user: null })).toBe('loading');
    expect(resolveAdminGuard({ mounted: true, isLoading: false, user: null })).toBe('unauthenticated');
    expect(resolveAdminGuard({ mounted: true, isLoading: false, user: { role: 'user' } })).toBe('forbidden');
    expect(resolveAdminGuard({ mounted: true, isLoading: false, user: { role: 'ADMIN' } })).toBe('allowed');
  });
});
