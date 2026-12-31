import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getOwnedProject, getSupabaseAdmin } from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ShareBodySchema = z
  .object({
    noteToClient: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .optional();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; vid: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, vid } = await context.params;
    if (!UUID_RE.test(id) || !UUID_RE.test(vid)) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const db = getSupabaseAdmin();
    const existingRes = await db
      .from('final_briefs')
      .select('id')
      .eq('id', vid)
      .eq('project_id', id)
      .maybeSingle();

    if (existingRes.error) throw existingRes.error;
    if (!existingRes.data) {
      return NextResponse.json({ error: 'Brief version not found.' }, { status: 404 });
    }

    const parsed = await parseJsonBody(request, ShareBodySchema, {
      maxBytes: 8 * 1024,
      invalidMessage: 'Invalid request payload.',
    });
    if (!parsed.ok) return parsed.response;
    const noteToClient = parsed.data?.noteToClient ?? null;

    const rpcRes = await db.rpc('share_draft', {
      p_version_id: vid,
      p_builder_id: builder.id,
      p_note_to_client: noteToClient,
    });

    if (rpcRes.error) {
      if (rpcRes.error.message.includes('only draft versions can be shared')) {
        return NextResponse.json(
          { error: 'Only draft versions can be shared.' },
          { status: 409 }
        );
      }
      throw new Error(`share_draft: ${rpcRes.error.message}`);
    }

    return NextResponse.json({ brief: rpcRes.data });
  } catch (error) {
    safeLogError('POST /api/projects/[id]/final/[vid]/share', error);
    return NextResponse.json(
      { error: 'Unable to share draft with client.' },
      { status: 500 }
    );
  }
}
