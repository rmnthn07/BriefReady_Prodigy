import 'server-only';
import { createHash } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import {
  getBuilderByWorkspaceTokenHash,
  getOrCreateBuilderByWorkspaceTokenHash,
  type PublicBuilder,
} from '@/lib/db';

export const WORKSPACE_COOKIE_NAME = 'briefready_workspace';
export const WORKSPACE_HASH_HEADER = 'x-briefready-workspace-hash';
const WORKSPACE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // 256-bit base64url
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function hashWorkspaceToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type CurrentBuilder = {
  id: string | null;
  display_name: string;
  notifications_seen_at: string | null;
};

/**
 * Resolves only the SHA-256 hash of the current browser's workspace cookie token.
 * Never returns the raw token and never falls back to a shared identifier.
 */
export async function getWorkspaceTokenHash(): Promise<string | null> {
  const [headerStore, cookieStore] = await Promise.all([headers(), cookies()]);

  const headerHash = headerStore.get(WORKSPACE_HASH_HEADER)?.trim().toLowerCase();
  if (headerHash && SHA256_HEX_RE.test(headerHash)) {
    return headerHash;
  }

  const rawCookie = cookieStore.get(WORKSPACE_COOKIE_NAME)?.value;
  if (rawCookie && WORKSPACE_TOKEN_RE.test(rawCookie)) {
    return hashWorkspaceToken(rawCookie);
  }

  return null;
}

/**
 * Read-only lookup for Server Components / layouts.
 * Returns an empty workspace descriptor (id: null) if the cookie is missing,
 * unknown, or has not yet created a project. Never creates a builder row.
 */
export async function getCurrentBuilder(): Promise<CurrentBuilder> {
  const tokenHash = await getWorkspaceTokenHash();
  if (!tokenHash) {
    return {
      id: null,
      display_name: 'My Workspace',
      notifications_seen_at: null,
    };
  }

  try {
    const builder = await getBuilderByWorkspaceTokenHash(tokenHash);
    if (!builder) {
      return {
        id: null,
        display_name: 'My Workspace',
        notifications_seen_at: null,
      };
    }

    return {
      id: builder.id,
      display_name: builder.display_name || 'My Workspace',
      notifications_seen_at: builder.notifications_seen_at ?? null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[getCurrentBuilder] Database unreachable: ${msg}`);
    return {
      id: null,
      display_name: 'My Workspace',
      notifications_seen_at: null,
    };
  }
}

/**
 * Read-only workspace lookup for API routes.
 * Returns null if the workspace cookie is missing, invalid, or has no DB row yet.
 * Never creates a row and never falls back to another workspace.
 */
export async function getAuthenticatedBuilder(): Promise<PublicBuilder | null> {
  const tokenHash = await getWorkspaceTokenHash();
  if (!tokenHash) return null;

  return getBuilderByWorkspaceTokenHash(tokenHash);
}

/**
 * Concurrency-safe lazy creation of the workspace's builders row.
 * Call only on first project creation (or first client creation).
 */
export async function getOrCreateWorkspaceBuilder(): Promise<PublicBuilder | null> {
  const tokenHash = await getWorkspaceTokenHash();
  if (!tokenHash) return null;

  return getOrCreateBuilderByWorkspaceTokenHash(tokenHash);
}
