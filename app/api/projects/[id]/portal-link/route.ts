import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getAppBaseUrl, parseJsonBody, safeLogError } from '@/lib/security/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';
import { getOwnedProject, getSupabaseAdmin } from '@/lib/db';
import { handlePortalLinkRequest } from '@/lib/tokens/portalLink';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BodySchema = z
  .object({
    rotate: z.boolean().optional(),
  })
  .strict()
  .optional();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const clientIp = getClientIp(request);
    const [wsAllowed, ipAllowed] = await Promise.all([
      checkRateLimit({
        scope: 'portal_link:ws',
        identifier: builder.id,
        maxRequests: 20,
        windowSeconds: 3600,
      }),
      checkRateLimit({
        scope: 'portal_link:ip',
        identifier: clientIp,
        maxRequests: 40,
        windowSeconds: 3600,
      }),
    ]);
    if (!wsAllowed || !ipAllowed) {
      return NextResponse.json(
        { error: 'Too many portal link requests. Please try again later.' },
        { status: 429 }
      );
    }

    const bodyResult = await parseJsonBody(request, BodySchema, {
      maxBytes: 4 * 1024,
      invalidMessage: 'Invalid request payload.',
    });
    if (!bodyResult.ok) return bodyResult.response;
    const rotate = Boolean(bodyResult.data?.rotate);

    const db = getSupabaseAdmin();
    const result = await handlePortalLinkRequest(
      {
        projectId: id,
        builderId: builder.id,
        baseUrl: getAppBaseUrl(request),
        rotate,
      },
      {
        findActivePortalLink: async (projectId) => {
          const existingRes = await db
            .from('share_links')
            .select('created_at')
            .eq('project_id', projectId)
            .eq('kind', 'portal')
            .eq('revoked', false)
            .maybeSingle();

          if (existingRes.error) {
            throw existingRes.error;
          }
          return existingRes.data
            ? { created_at: existingRes.data.created_at }
            : null;
        },
        rotatePortalLink: async ({ projectId, builderId, tokenHash, rotate: shouldRotate }) => {
          const rpcRes = await db.rpc('rotate_portal_link', {
            p_project_id: projectId,
            p_builder_id: builderId,
            p_token_hash: tokenHash,
            p_rotate: shouldRotate,
          });

          if (rpcRes.error) {
            throw rpcRes.error;
          }

          const row = Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data;
          if (!row) {
            throw new Error('rotate_portal_link returned no rows');
          }
          return {
            created: Boolean(row.created),
            created_at: String(row.created_at),
          };
        },
      }
    );

    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    safeLogError('POST /api/projects/[id]/portal-link', error);
    return NextResponse.json(
      { error: 'Unable to create the client portal link.' },
      { status: 500 }
    );
  }
}
