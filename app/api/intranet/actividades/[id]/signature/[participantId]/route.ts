import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { signatureAbsolutePath } from '@/lib/actividades/signature';
import { actividadStaff, staffUnauthorized } from '@/lib/actividades/staff';
import { getActivity } from '@/lib/actividades/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: { id: string; participantId: string } }
) {
  if (!actividadStaff()) return staffUnauthorized();

  const activity = await getActivity(params.id);
  if (!activity) {
    return NextResponse.json({ ok: false, message: 'No encontrada' }, { status: 404 });
  }
  const person = activity.participants.find((item) => item.id === params.participantId);
  if (!person?.signatureFile) {
    return NextResponse.json({ ok: false, message: 'Sin firma' }, { status: 404 });
  }

  try {
    const buffer = await readFile(signatureAbsolutePath(activity.id, person.id));
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ ok: false, message: 'Firma no disponible' }, { status: 404 });
  }
}
