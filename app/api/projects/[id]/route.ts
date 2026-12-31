import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import {
  createClient,
  getClientById,
  getProjectById,
  getSupabaseAdmin,
  getWorkspaceProjectBundle,
  logProjectEvent,
  updateClient,
  updateProject,
} from '@/lib/db';
import { parseJsonBody, safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UpdateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    clientName: z.string().trim().min(1).max(200).optional(),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.clientName !== undefined, {
    message: 'Provide a project name or client name to update.',
  });

export async function GET(
  _request: NextRequest,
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

    const bundle = await getWorkspaceProjectBundle(id, builder.id);
    if (!bundle) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    return NextResponse.json(bundle);
  } catch (err) {
    console.error('GET /api/projects/[id] error:', err);
    return NextResponse.json(
      { error: 'Unable to load project.' },
      { status: 500 }
    );
  }
}

export async function PATCH(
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

    const bodyResult = await parseJsonBody(request, UpdateProjectSchema, {
      maxBytes: 16 * 1024,
      invalidMessage: 'Please enter a valid project or client name.',
    });
    if (!bodyResult.ok) return bodyResult.response;
    const { name, clientName } = bodyResult.data;

    const existing = await getProjectById(id, builder.id);
    if (!existing) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    let updatedProject = existing;
    let updatedClient = existing.client_id
      ? await getClientById(existing.client_id, builder.id)
      : null;

    if (clientName !== undefined) {
      if (updatedClient) {
        const renamed = await updateClient(updatedClient.id, builder.id, {
          name: clientName,
        });
        if (renamed) updatedClient = renamed;
      } else {
        const created = await createClient({
          builderId: builder.id,
          name: clientName,
          email: null,
          company: null,
        });
        updatedClient = created;
        const linked = await updateProject(id, builder.id, {
          clientId: created.id,
          ...(name !== undefined ? { name } : {}),
        });
        if (linked) updatedProject = linked;
      }
    }

    if (name !== undefined && updatedProject.name !== name) {
      const renamed = await updateProject(id, builder.id, { name });
      if (renamed) updatedProject = renamed;
    }

    return NextResponse.json({
      project: updatedProject,
      client: updatedClient,
    });
  } catch (err) {
    safeLogError('PATCH /api/projects/[id]', err);
    return NextResponse.json(
      { error: 'Unable to update project.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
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

    const existing = await getProjectById(id, builder.id);
    if (!existing) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const updated = await updateProject(id, builder.id, {
      archivedAt: new Date().toISOString(),
    });
    if (!updated) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    // Revoke any active share links for this removed project
    const db = getSupabaseAdmin();
    await db
      .from('share_links')
      .update({ revoked: true })
      .eq('project_id', id)
      .eq('revoked', false);

    await logProjectEvent({
      projectId: id,
      builderId: builder.id,
      eventType: 'archived',
      detail: { name: existing.name },
    });

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    safeLogError('DELETE /api/projects/[id]', err);
    return NextResponse.json(
      { error: 'Unable to delete project.' },
      { status: 500 }
    );
  }
}
