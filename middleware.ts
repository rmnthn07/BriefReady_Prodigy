import { NextRequest, NextResponse } from 'next/server';

const DEVICE_COOKIE_NAME = 'briefready_device';
const DEVICE_HEADER_NAME = 'x-briefready-device';
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

async function signValueEdge(value: string): Promise<string | null> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) return null;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  const sig = btoa(String.fromCharCode(...new Uint8Array(mac)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${value}.${sig}`;
}

async function verifySignedValueEdge(cookieValue: string): Promise<string | null> {
  const dotIdx = cookieValue.indexOf('.');
  if (dotIdx <= 0) return null;
  const value = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  if (!value || !sig) return null;

  const expected = await signValueEdge(value);
  if (!expected) return null;
  const expectedSig = expected.slice(expected.indexOf('.') + 1);
  if (sig.length !== expectedSig.length) return null;

  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  }
  return diff === 0 ? value : null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/login') {
    return NextResponse.redirect(new URL('/', request.url));
  }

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

  if (isPublicClientRoute) {
    const res = NextResponse.next();
    if (!pathname.startsWith('/api/')) {
      res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    return res;
  }

  let deviceToken = request.cookies.get(DEVICE_COOKIE_NAME)?.value ?? null;
  let shouldSetCookie = false;

  if (deviceToken) {
    const verifiedId = await verifySignedValueEdge(deviceToken);
    if (!verifiedId || !UUID_RE.test(verifiedId)) {
      deviceToken = null;
    }
  }

  if (!deviceToken) {
    const newDeviceId = crypto.randomUUID();
    const signed = await signValueEdge(newDeviceId);
    if (signed) {
      deviceToken = signed;
      shouldSetCookie = true;
    }
  }

  const requestHeaders = new Headers(request.headers);
  if (deviceToken) {
    requestHeaders.set(DEVICE_HEADER_NAME, deviceToken);
  } else {
    requestHeaders.delete(DEVICE_HEADER_NAME);
  }

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });

  if (shouldSetCookie && deviceToken) {
    res.cookies.set(DEVICE_COOKIE_NAME, deviceToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: DEVICE_COOKIE_MAX_AGE,
    });
  }

  if (!pathname.startsWith('/api/')) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|media/|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
