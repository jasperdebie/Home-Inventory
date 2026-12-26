import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { MAX_UPLOAD_BYTES, isPdf, processImage } from '@/lib/uploads';
import { isDriveConfigured, uploadToDrive } from '@/lib/drive';
import { DRIVE_URL_PREFIX } from '@/lib/invoices/shared';

export const runtime = 'nodejs';

/** Foto's en PDF's van facturen: opgeslagen in Google Drive, niet op schijf of in de database. */
export async function POST(request: NextRequest) {
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get('file');
  } catch {
    return NextResponse.json({ error: 'Ongeldige upload' }, { status: 400 });
  }

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Geen bestand ontvangen' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Bestand is te groot (max 15 MB)' }, { status: 413 });
  }

  const looksLikePdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!looksLikePdf && !file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Enkel afbeeldingen en PDF-bestanden zijn toegestaan' }, { status: 400 });
  }
  if (!isDriveConfigured()) {
    return NextResponse.json({ error: 'Google Drive is niet ingesteld (GOOGLE_DRIVE_*)' }, { status: 500 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (looksLikePdf && !isPdf(buffer)) {
    return NextResponse.json({ error: 'Dit is geen geldig PDF-bestand' }, { status: 400 });
  }

  try {
    const name = randomUUID();
    if (looksLikePdf) {
      const id = await uploadToDrive(`${name}.pdf`, 'application/pdf', buffer);
      return NextResponse.json({ url: `${DRIVE_URL_PREFIX}${id}.pdf`, kind: 'pdf' }, { status: 201 });
    }
    const id = await uploadToDrive(`${name}.webp`, 'image/webp', await processImage(buffer, 'document'));
    return NextResponse.json({ url: `${DRIVE_URL_PREFIX}${id}.webp`, kind: 'image' }, { status: 201 });
  } catch (error) {
    console.error('Invoice file upload failed', error);
    return NextResponse.json({ error: 'Bestand opslaan in Google Drive mislukt' }, { status: 500 });
  }
}
