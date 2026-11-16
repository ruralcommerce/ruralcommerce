import { NextResponse } from 'next/server';
import { cleanDeviceId, parseGeo } from '@/lib/actividades/geo';
import { jsonError } from '@/lib/actividades/http';
import { publicActivity, publicParticipant, publicRosterPerson } from '@/lib/actividades/public';
import { checkInWithSignature, findPublicByInvite } from '@/lib/actividades/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: { code: string } }) {
  const activity = await findPublicByInvite(params.code);
  if (!activity) return NextResponse.json({ ok: false, message: 'No encontrada' }, { status: 404 });
  return NextResponse.json({
    ok: true,
    activity: {
      ...publicActivity(activity),
      checkInOpen: activity.status === 'abierta',
      presentCount: activity.participants.filter((person) => person.state === 'presente').length,
      listCount: activity.participants.length,
      roster: activity.participants
        .filter((person) => person.state !== 'ausente')
        .map(publicRosterPerson)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    },
  });
}

export async function POST(request: Request, { params }: { params: { code: string } }) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      participantId?: string;
      person?: {
        name?: string;
        phone?: string;
        email?: string;
        sex?: string;
        age?: string | number;
        locality?: string;
        organization?: string;
        companyName?: string;
        documentId?: string;
      };
      signature?: unknown;
      geo?: unknown;
      deviceId?: string;
    };
    const result = await checkInWithSignature(params.code, {
      participantId: body.participantId,
      person: body.person,
      signature: body.signature,
      geo: parseGeo(body.geo),
      deviceId: cleanDeviceId(body.deviceId),
    });
    return NextResponse.json({
      ok: true,
      already: result.already,
      activity: publicActivity(result.activity),
      participant: publicParticipant(result.participant),
    });
  } catch (err) {
    return jsonError(err);
  }
}
