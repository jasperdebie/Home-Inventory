import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { MAX_UPLOAD_BYTES, processImage } from '@/lib/uploads';
import { isDriveConfigured, uploadToDrive } from '@/lib/drive';
import {
  MAINTENANCE_DOCUMENT_TYPES,
  MAINTENANCE_DRIVE_FOLDER_ENV,
  MAINTENANCE_DRIVE_URL_PREFIX,
} from '@/lib/maintenance/shared';

export const runtime = 'nodejs';

/** Foto's bij woningonderhoud & klusjes: opgeslagen in een eigen Google Drive-map. */
export async function POST(request: NextRequest) {
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get('file');
  } catch {
    return NextResponse.json({ error: 'Ongeldige upload' }, { status: 400 });
  }

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Geen foto ontvangen' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Foto is te groot (max 15 MB)' }, { status: 413 });
  }
  const isImage = file.type.startsWith('image/');
  const docExt = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (!isImage && !(docExt in MAINTENANCE_DOCUMENT_TYPES)) {
    return NextResponse.json(
      { error: "Enkel foto's of bestanden (pdf, doc(x), xls(x), txt) zijn toegestaan" },
      { status: 400 },
    );
  }
  if (!isDriveConfigured(MAINTENANCE_DRIVE_FOLDER_ENV)) {
    return NextResponse.json(
      { error: `Google Drive-map voor woningonderhoud is niet ingesteld (${MAINTENANCE_DRIVE_FOLDER_ENV})` },
      { status: 500 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const folderId = process.env[MAINTENANCE_DRIVE_FOLDER_ENV]!;
    const ext = isImage ? 'webp' : docExt;
    const data = isImage ? await processImage(buffer, 'default') : buffer;
    const mime = isImage ? 'image/webp' : MAINTENANCE_DOCUMENT_TYPES[docExt];
    const id = await uploadToDrive(`${randomUUID()}.${ext}`, mime, data, folderId);
    return NextResponse.json({ url: `${MAINTENANCE_DRIVE_URL_PREFIX}${id}.${ext}` }, { status: 201 });
  } catch (error) {
    console.error('Maintenance photo upload failed', error);
    return NextResponse.json({ error: 'Foto opslaan in Google Drive mislukt' }, { status: 500 });
  }
}
