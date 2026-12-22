import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_COOKIE_NAME, verifyAdminSession } from '@/lib/admin-auth';

const ADMIN_PAGE_PREFIXES = ['/dashboard', '/farmers', '/admins', '/advisory', '/history', '/chat'];
const ADMIN_AUTH_PREFIXES = ['/admin', '/api/auth'];
const ADMIN_ONLY_API_PREFIXES = [
  '/api/farmers/bulk',
  '/api/farmers/send-group-sms',
  '/api/sms-logs',
  '/api/admins',
];

function getAppMode(): 'farmer' | 'admin' | 'both' {
  const raw = (process.env.APP_MODE || 'both').trim().toLowerCase();
  if (raw === 'farmer' || raw === 'admin') return raw;
  return 'both';
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const appMode = getAppMode();

  const isAdminPage = ADMIN_PAGE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isAdminAuthRoute = ADMIN_AUTH_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isAdminFarmersList = pathname === '/api/farmers' && request.method === 'GET';
  const isAdminApi =
    isAdminFarmersList ||
    ADMIN_ONLY_API_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // 1. Public Farmer-only deployment: hide ALL admin pages, auth endpoints & admin APIs (404)
  if (appMode === 'farmer') {
    if (isAdminPage || isAdminAuthRoute || isAdminApi) {
      return new NextResponse('Not Found', { status: 404 });
    }
    if (pathname === '/role-selection') {
      return NextResponse.redirect(new URL('/farmer', request.url));
    }
    return NextResponse.next();
  }

  // 2. Private Admin-only deployment: send root directly to admin dashboard/login
  if (appMode === 'admin' && (pathname === '/' || pathname === '/role-selection')) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (!isAdminPage && !isAdminApi) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSession(token);

  if (!session) {
    if (isAdminApi) {
      return NextResponse.json(
        { error: 'Admin authentication required.' },
        { status: 401 }
      );
    }
    const loginUrl = new URL('/admin/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/role-selection',
    '/admin/:path*',
    '/dashboard/:path*',
    '/farmers/:path*',
    '/admins/:path*',
    '/advisory/:path*',
    '/history/:path*',
    '/chat/:path*',
    '/api/auth/:path*',
    '/api/farmers',
    '/api/farmers/bulk',
    '/api/farmers/send-group-sms',
    '/api/sms-logs',
    '/api/admins',
  ],
};
