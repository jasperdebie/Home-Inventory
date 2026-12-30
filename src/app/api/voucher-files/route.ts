import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { isPdf, MAX_UPLOAD_BYTES, processImage } from '@/lib/uploads';
import { isDriveConfigured, uploadToDrive } from '@/lib/drive';
import { VOUCHER_DRIVE_FOLDER_ENV, VOUCHER_DRIVE_URL_PREFIX } from '@/lib/vouchers/shared';

export const runtime = 'nodejs';

/** Foto's (scherpe documentkwaliteit voor QR/barcodes) en PDF's van kadobonnen in Google Drive. */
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
  if (!isDriveConfigured(VOUCHER_DRIVE_FOLDER_ENV)) {
    return NextResponse.json(
      { error: `Google Drive-map voor kadobonnen is niet ingesteld (${VOUCHER_DRIVE_FOLDER_ENV})` },
      { status: 500 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (looksLikePdf && !isPdf(buffer)) {
    return NextResponse.json({ error: 'Dit is geen geldig PDF-bestand' }, { status: 400 });
  }

  try {
    const folderId = process.env[VOUCHER_DRIVE_FOLDER_ENV]!;
    const name = randomUUID();
    if (looksLikePdf) {
      const id = await uploadToDrive(`${name}.pdf`, 'application/pdf', buffer, folderId);
      return NextResponse.json({ url: `${VOUCHER_DRIVE_URL_PREFIX}${id}.pdf`, kind: 'pdf' }, { status: 201 });
    }
    const id = await uploadToDrive(`${name}.webp`, 'image/webp', await processImage(buffer, 'document'), folderId);
    return NextResponse.json({ url: `${VOUCHER_DRIVE_URL_PREFIX}${id}.webp`, kind: 'image' }, { status: 201 });
  } catch (error) {
    console.error('Voucher file upload failed', error);
    return NextResponse.json({ error: 'Bestand opslaan in Google Drive mislukt' }, { status: 500 });
  }
}
