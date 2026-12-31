import 'server-only';
import { assertOk, getSupabaseAdmin, unwrap, unwrapNullable } from '../client';
import type { PublicBuilder } from '../types';

const PUBLIC_BUILDER_COLUMNS =
  'id, email, display_name, is_active, created_at, last_login_at, notifications_seen_at';

async function retryTransientDb<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!/fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND/i.test(msg) || i === attempts - 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250 * (i + 1)));
    }
  }
  throw lastErr;
}

/**
 * Looks up an active builder row by the SHA-256 hex hash of its workspace cookie token.
 * Read-only: returns null if no row exists yet.
 */
export async function getBuilderByWorkspaceTokenHash(
  tokenHash: string
): Promise<PublicBuilder | null> {
  return retryTransientDb(async () => {
    const db = getSupabaseAdmin();
    const result = await db
      .from('builders')
      .select(PUBLIC_BUILDER_COLUMNS)
      .eq('workspace_token_hash', tokenHash)
      .eq('is_active', true)
      .maybeSingle();

    return unwrapNullable<PublicBuilder>(
      result,
      'getBuilderByWorkspaceTokenHash'
    );
  });
}

/**
 * Atomically resolves or creates a builder row for the given SHA-256 workspace token hash.
 * Uses the get_or_create_workspace_builder RPC for concurrency safety.
 */
export async function getOrCreateBuilderByWorkspaceTokenHash(
  tokenHash: string
): Promise<PublicBuilder> {
  return retryTransientDb(async () => {
    const db = getSupabaseAdmin();
    const rpcRes = await db.rpc('get_or_create_workspace_builder', {
      p_token_hash: tokenHash,
    });

    if (rpcRes.error) {
      throw new Error(`get_or_create_workspace_builder: ${rpcRes.error.message}`);
    }

    const rows = (Array.isArray(rpcRes.data) ? rpcRes.data : [rpcRes.data]).filter(
      Boolean
    ) as PublicBuilder[];

    if (rows[0]) return rows[0];

    const fallback = await db
      .from('builders')
      .select(PUBLIC_BUILDER_COLUMNS)
      .eq('workspace_token_hash', tokenHash)
      .eq('is_active', true)
      .single();

    return unwrap<PublicBuilder>(
      fallback,
      'getOrCreateBuilderByWorkspaceTokenHash:refetch'
    );
  });
}

/**
 * Fetches a builder's public profile by ID (omits password_hash).
 */
export async function getBuilderById(
  builderId: string
): Promise<PublicBuilder | null> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .select(PUBLIC_BUILDER_COLUMNS)
    .eq('id', builderId)
    .maybeSingle();

  return unwrapNullable<PublicBuilder>(result, 'getBuilderById');
}

/**
 * Marks all notifications as seen for the given workspace builder.
 */
export async function markBuilderNotificationsSeen(
  builderId: string
): Promise<void> {
  const db = getSupabaseAdmin();
  const result = await db
    .from('builders')
    .update({ notifications_seen_at: new Date().toISOString() })
    .eq('id', builderId);

  assertOk(result, 'markBuilderNotificationsSeen');
}
