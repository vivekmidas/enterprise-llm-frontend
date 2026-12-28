import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  getRequiredPermissionForPath,
  hasPermissionScope,
  getDefaultRedirectForPermissions,
} from '@/lib/config/route_permissions';

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:8000').replace(
  /\/+$/,
  '',
);

interface VerifiedUser {
  id?: string | number;
  role?: string;
  permissions?: string[];
  domain_id?: string;
  default_route?: string;
}

/**
 * Authoritatively verifies the session token cookie via backend GET /auth/me
 * (validates signature, expiry, server-side jti revocation, and active status).
 * Returns null if invalid, expired, revoked, or backend verification fails.
 */
async function verifyTokenWithBackend(token: string): Promise<VerifiedUser | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/auth/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `token=${token}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as VerifiedUser;
    return data && data.id ? data : null;
  } catch {
    return null;
  }
}

function clearAndRedirectOrNext(request: NextRequest, isPublicPath: boolean): NextResponse {
  const res = isPublicPath
    ? NextResponse.next()
    : NextResponse.redirect(new URL('/login', request.url));
  res.cookies.delete('token');
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publicPaths = ['/login', '/signup', '/'];
  const isPublicPath = publicPaths.includes(pathname);
  const token = request.cookies.get('token')?.value;

  // Case 1: Unauthenticated User Access
  if (!token) {
    if (!isPublicPath) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next();
  }

  // Verify token authoritatively with backend /auth/me (fail closed & clear stale cookie).
  const user = await verifyTokenWithBackend(token);
  if (!user) {
    return clearAndRedirectOrNext(request, isPublicPath);
  }

  const userPermissions: string[] = user.permissions || [];
  const userRole: string = user.role || '';
  const domainId: string | undefined = user.domain_id;
  const defaultRoute: string | undefined = user.default_route;

  // Case 2: Authenticated User Accessing Auth Pages (/login, /signup)
  if (isPublicPath && pathname !== '/') {
    const defaultLandingPage =
      getDefaultRedirectForPermissions(userPermissions, userRole, domainId, defaultRoute) ||
      defaultRoute ||
      (domainId ? `/${domainId}` : null);

    if (defaultLandingPage && defaultLandingPage !== pathname) {
      return NextResponse.redirect(new URL(defaultLandingPage, request.url));
    }
    return NextResponse.next();
  }

  // Case 3: URL Route-Permission Authorization Guard
  const requiredPermission = getRequiredPermissionForPath(pathname);
  if (requiredPermission) {
    const isSystemSuperAdmin =
      userRole === 'system_admin' ||
      userRole === 'admin' ||
      userRole === 'tenant_admin' ||
      hasPermissionScope(userPermissions, 'system:admin:*') ||
      hasPermissionScope(userPermissions, 'admin:*:*') ||
      hasPermissionScope(userPermissions, '*:*:*');
    const isStudioFallbackAuthorized =
      requiredPermission === 'studio:hub:view' &&
      (userRole === 'workflow_designer' ||
        hasPermissionScope(userPermissions, 'workflows:builder:view') ||
        hasPermissionScope(userPermissions, 'admin:workflows:view'));

    const isAuthorized =
      isSystemSuperAdmin ||
      isStudioFallbackAuthorized ||
      hasPermissionScope(userPermissions, requiredPermission);

    if (!isAuthorized) {
      const fallbackRoute =
        getDefaultRedirectForPermissions(userPermissions, userRole, domainId, defaultRoute) || '/';

      if (fallbackRoute && fallbackRoute !== pathname) {
        return NextResponse.redirect(new URL(fallbackRoute, request.url));
      }
      if (pathname !== '/') {
        return NextResponse.redirect(new URL('/', request.url));
      }
      return NextResponse.next();
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|js|css|map)$).*)',
  ],
};
