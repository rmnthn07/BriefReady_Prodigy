import { NextRequest, NextResponse } from 'next/server';

const WORKSPACE_COOKIE_NAME = 'briefready_workspace';
const WORKSPACE_HASH_HEADER = 'x-briefready-workspace-hash';
const WORKSPACE_COOKIE_MAX_AGE = 60 * 60 * 24 * 400; // 400 days (browser max)
const WORKSPACE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 256-bit base64url

function isStateChangingMethod(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
}

function isAllowedOrigin(request: NextRequest): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }

  const expectedOrigins = new Set<string>([request.nextUrl.origin]);
  const configuredBase = process.env.APP_BASE_URL?.trim();
  if (configuredBase) {
    try {
      expectedOrigins.add(new URL(configuredBase).origin);
    } catch {
      // Ignore malformed APP_BASE_URL here; lib/env.ts validates it on server routes
    }
  }

  return expectedOrigins.has(origin);
}

function generateWorkspaceToken(): string {
  const bytes = new Uint8Array(32); // 256 bits
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/api/') && isStateChangingMethod(request.method)) {
    if (!isAllowedOrigin(request)) {
      return NextResponse.json(
        { error: 'Cross-site requests are not allowed.' },
        { status: 403 }
      );
    }
  }

  const isPublicClientRoute =
    pathname.startsWith('/c/') || pathname.startsWith('/api/public/');

  const requestHeaders = new Headers(request.headers);
  // Never trust a client-supplied workspace hash header
  requestHeaders.delete(WORKSPACE_HASH_HEADER);

  const isPrivatePath =
    pathname.startsWith('/api/') ||
    pathname.startsWith('/c/') ||
    pathname.startsWith('/projects') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/clients') ||
    pathname.startsWith('/insights') ||
    pathname.startsWith('/requirements') ||
    pathname.startsWith('/approvals') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/help');

  if (isPublicClientRoute) {
    const res = NextResponse.next({
      request: { headers: requestHeaders },
    });
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return res;
  }

  const existingToken = request.cookies.get(WORKSPACE_COOKIE_NAME)?.value ?? null;
  const hasValidToken = Boolean(existingToken && WORKSPACE_TOKEN_RE.test(existingToken));
  const workspaceToken = hasValidToken ? existingToken! : generateWorkspaceToken();
  const tokenHash = await sha256Hex(workspaceToken);

  requestHeaders.set(WORKSPACE_HASH_HEADER, tokenHash);

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });

  // Set on first visit and refresh lifetime on use
  res.cookies.set(WORKSPACE_COOKIE_NAME, workspaceToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: WORKSPACE_COOKIE_MAX_AGE,
  });

  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (isPrivatePath) {
    res.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|media/|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
