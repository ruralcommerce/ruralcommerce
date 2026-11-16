import { mkdir, unlink, writeFile } from 'fs/promises';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), 'data');
const SIGNATURES_DIR = path.join(DATA_DIR, 'actividades-signatures');
const MAX_BYTES = 180_000;
const PNG_PREFIX = 'data:image/png;base64,';

export function signatureRelativePath(activityId: string, participantId: string) {
  return path.posix.join('actividades-signatures', activityId, `${participantId}.png`);
}

export function signatureAbsolutePath(activityId: string, participantId: string) {
  return path.join(SIGNATURES_DIR, activityId, `${participantId}.png`);
}

/** Parse a PNG data URL from the signature pad. Returns raw bytes. */
export function parseSignatureDataUrl(value: unknown): Buffer {
  if (typeof value !== 'string') {
    throw new Error('Falta la firma en pantalla');
  }
  const raw = value.trim();
  if (!raw.startsWith(PNG_PREFIX)) {
    throw new Error('La firma debe ser una imagen PNG');
  }
  const b64 = raw.slice(PNG_PREFIX.length).replace(/\s+/g, '');
  if (b64.length < 80) {
    throw new Error('Dibuja tu firma en el recuadro');
  }
  let buffer: Buffer;
  try {
    buffer = Buffer.from(b64, 'base64');
  } catch {
    throw new Error('Firma inválida');
  }
  if (buffer.length < 40 || buffer.length > MAX_BYTES) {
    throw new Error('La firma es demasiado grande o está vacía');
  }
  // PNG magic
  if (buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4e || buffer[3] !== 0x47) {
    throw new Error('Firma inválida');
  }
  return buffer;
}

export async function saveParticipantSignature(
  activityId: string,
  participantId: string,
  dataUrl: unknown
): Promise<string> {
  const buffer = parseSignatureDataUrl(dataUrl);
  const abs = signatureAbsolutePath(activityId, participantId);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buffer);
  return signatureRelativePath(activityId, participantId);
}

export async function deleteParticipantSignature(activityId: string, participantId: string) {
  try {
    await unlink(signatureAbsolutePath(activityId, participantId));
  } catch {
    // ignore missing file
  }
}
