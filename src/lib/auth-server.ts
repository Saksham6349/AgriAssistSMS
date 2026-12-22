'use server';

import { cookies } from 'next/headers';
import { ADMIN_COOKIE_NAME, verifyAdminSession } from '@/lib/admin-auth';

export interface VerifiedUser {
  uid: string;
  email?: string;
  isAdmin: boolean;
  verified: boolean;
}

/**
 * Verifies the current request's admin session cookie (HttpOnly HMAC-SHA256).
 * Replaces the legacy Firebase ID token check after migrating to MongoDB auth.
 *
 * - If `requireAdmin` is true and no valid admin session cookie exists in production,
 *   throws Unauthorized (fail closed).
 * - Public farmer actions rely on distributed Upstash Redis rate limiting and strict
 *   input validation.
 */
export async function verifyServerAuth(
  _legacyToken?: string,
  options?: { requireAdmin?: boolean }
): Promise<VerifiedUser> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSession(token);

  if (session) {
    return {
      uid: session.email,
      email: session.email,
      isAdmin: true,
      verified: true,
    };
  }

  const mustRequireAdmin =
    options?.requireAdmin === true &&
    (process.env.NODE_ENV === 'production' || process.env.REQUIRE_AUTH_IN_DEV === 'true');

  if (mustRequireAdmin) {
    throw new Error('Unauthorized: Admin session required.');
  }

  return { uid: 'public', isAdmin: false, verified: false };
}
