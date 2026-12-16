export const ROLES = ['super_admin', 'admin', 'wholesale', 'retail'];

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  wholesale: 'Wholesale',
  retail: 'Retail',
};

/**
 * Normalize legacy role names ('user' -> 'retail', 'b2b' -> 'wholesale').
 * Defaults to 'retail' when missing or unknown.
 * @param {string | null | undefined} role
 * @returns {'super_admin' | 'admin' | 'wholesale' | 'retail'}
 */
export function normalizeRole(role) {
  if (role === 'user' || !role) return 'retail';
  if (role === 'b2b') return 'wholesale';
  if (role === 'super_admin' || role === 'admin' || role === 'wholesale' || role === 'retail') {
    return role;
  }
  return 'retail';
}

/**
 * @param {string | null | undefined} role
 */
export function isAdminRole(role) {
  const normalized = normalizeRole(role);
  return normalized === 'admin' || normalized === 'super_admin';
}

/**
 * @param {string | null | undefined} role
 */
export function isSuperAdminRole(role) {
  return normalizeRole(role) === 'super_admin';
}

/**
 * @param {string | null | undefined} role
 */
export function isWholesaleRole(role) {
  return normalizeRole(role) === 'wholesale';
}
