import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { checkRateLimit, getClientIp } from '@/lib/security/rateLimit';
import { getWorkspaceProjectBundle, getSupabaseAdmin } from '@/lib/db';
import { AiValidationError, generateJson } from '@/lib/ai/generateJson';
import { buildQuestionPrompt, QUESTION_JSON_SCHEMA, QuestionDraftSchema } from '@/lib/ai/question';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
const Input = z.object({ requirementId: z.string().uuid(), intent: z.string().trim().min(3).max(500) });

export async function POST(request: NextRequest) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });
    const clientIp = getClientIp(request);
    const [wsAllowed, ipAllowed] = await Promise.all([
      checkRateLimit({ scope: 'ai:ws', identifier: builder.id, maxRequests: 15, windowSeconds: 3600 }),
      checkRateLimit({ scope: 'ai:ip', identifier: clientIp, maxRequests: 30, windowSeconds: 3600 }),
    ]);
    if (!wsAllowed || !ipAllowed) {
      return NextResponse.json({ error: 'Too many AI requests recently. Please wait and try again.' }, { status: 429 });
    }
    const parsed = Input.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Add a short intent before generating.' }, { status: 400 });
    const db = getSupabaseAdmin();
    const requirementRes = await db.from('requirements').select('project_id').eq('id', parsed.data.requirementId).maybeSingle();
    if (requirementRes.error || !requirementRes.data) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });
    const bundle = await getWorkspaceProjectBundle(requirementRes.data.project_id, builder.id);
    const requirement = bundle?.requirements.find((item) => item.id === parsed.data.requirementId);
    if (!bundle || !requirement) return NextResponse.json({ error: 'Requirement not found.' }, { status: 404 });
    const draft = await generateJson(buildQuestionPrompt({ requirement, intent: parsed.data.intent, request: bundle.project.original_request }), QuestionDraftSchema, { task: 'question', jsonSchema: QUESTION_JSON_SCHEMA });
    return NextResponse.json(draft);
  } catch (error) {
    console.error('POST /api/questions/generate error:', error);
    return NextResponse.json({ error: error instanceof AiValidationError ? 'AI could not create a valid question. Nothing was saved.' : 'Unable to generate a question right now. Nothing was saved.' }, { status: 502 });
  }
}
