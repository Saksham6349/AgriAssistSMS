import { NextResponse } from 'next/server';
import { z } from 'zod';
import { timingSafeEqual, scryptSync } from 'crypto';
import { ADMIN_COOKIE_NAME, signAdminSession } from '@/lib/admin-auth';
import { getMongoDb, isMongoConfigured } from '@/lib/mongodb';
import { SlidingWindowRateLimiter } from '@/lib/rate-limit';

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});

const loginLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxPerKey: 8,
  maxKeys: 1000,
  prefix: 'admin_login',
});

function safeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function verifyScryptHash(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * POST /api/auth/login
 * Authenticates an admin via ADMIN_EMAIL / ADMIN_PASSWORD env vars or MongoDB `admins` collection.
 * Sets an HttpOnly signed session cookie.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a valid email and password.' }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  const password = parsed.data.password;

  const rateCheck = await loginLimiter.consume(email);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
      { status: 429 }
    );
  }

  let authenticated = false;

  // 1. Check env-configured admin account (optional bootstrap)
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD;
  if (envEmail && envPassword) {
    if (safeStringEqual(email, envEmail) && safeStringEqual(password, envPassword)) {
      authenticated = true;
    }
  }

  // 2. Check MongoDB `admins` collection (scrypt hashed password: "<salt>:<hex>")
  if (!authenticated && isMongoConfigured()) {
    try {
      const db = await getMongoDb();
      const adminDoc = await db.collection('admins').findOne({ email });
      if (adminDoc && adminDoc.disabled !== true && typeof adminDoc.passwordHash === 'string') {
        if (verifyScryptHash(password, adminDoc.passwordHash)) {
          authenticated = true;
        }
      }
    } catch (err) {
      console.error('MongoDB admin lookup failed:', err);
    }
  }

  // Fail closed with clear setup hint if no admin credentials exist yet
  if (!envEmail && !authenticated) {
    return NextResponse.json(
      { error: 'Invalid email or password. (Tip: set ADMIN_EMAIL and ADMIN_PASSWORD in .env for your first admin account.)' },
      { status: 401 }
    );
  }

  if (!authenticated) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }

  const { token, maxAge } = await signAdminSession(email);
  const res = NextResponse.json({ success: true, email, role: 'admin' });
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  });
  return res;
}
