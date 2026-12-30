import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { MAX_UPLOAD_BYTES, processImage } from '@/lib/uploads';
import { isDriveConfigured, uploadToDrive } from '@/lib/drive';
import { MAINTENANCE_DRIVE_FOLDER_ENV, MAINTENANCE_DRIVE_URL_PREFIX } from '@/lib/maintenance/shared';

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
  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Enkel afbeeldingen zijn toegestaan' }, { status: 400 });
  }
  if (!isDriveConfigured(MAINTENANCE_DRIVE_FOLDER_ENV)) {
    return NextResponse.json(
      { error: `Google Drive-map voor woningonderhoud is niet ingesteld (${MAINTENANCE_DRIVE_FOLDER_ENV})` },
      { status: 500 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const processed = await processImage(buffer, 'default');
    const folderId = process.env[MAINTENANCE_DRIVE_FOLDER_ENV]!;
    const id = await uploadToDrive(`${randomUUID()}.webp`, 'image/webp', processed, folderId);
    return NextResponse.json({ url: `${MAINTENANCE_DRIVE_URL_PREFIX}${id}.webp` }, { status: 201 });
  } catch (error) {
    console.error('Maintenance photo upload failed', error);
    return NextResponse.json({ error: 'Foto opslaan in Google Drive mislukt' }, { status: 500 });
  }
}
