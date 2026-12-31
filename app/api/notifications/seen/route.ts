import { NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { markBuilderNotificationsSeen } from '@/lib/db';
import { safeLogError } from '@/lib/security/http';

export const runtime = 'nodejs';

export async function POST() {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ ok: true });
    }

    await markBuilderNotificationsSeen(builder.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    safeLogError('POST /api/notifications/seen', err);
    return NextResponse.json(
      { error: 'Unable to update notifications.' },
      { status: 500 }
    );
  }
}
