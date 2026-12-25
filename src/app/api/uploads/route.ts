import { NextRequest, NextResponse } from 'next/server';
import { MAX_UPLOAD_BYTES, isPdf, saveImage, savePdf } from '@/lib/uploads';

export const runtime = 'nodejs';

/**
 * Zonder `profile`: enkel afbeeldingen, zoals altijd.
 * Met `profile=document` (facturen): ook PDF's, en afbeeldingen in hogere resolutie.
 */
export async function POST(request: NextRequest) {
  let file: FormDataEntryValue | null;
  let isDocument: boolean;
  try {
    const form = await request.formData();
    file = form.get('file');
    isDocument = form.get('profile') === 'document';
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
  if (looksLikePdf && !isDocument) {
    return NextResponse.json({ error: 'Enkel afbeeldingen zijn toegestaan' }, { status: 400 });
  }
  if (!looksLikePdf && !file.type.startsWith('image/')) {
    return NextResponse.json(
      { error: isDocument ? 'Enkel afbeeldingen en PDF-bestanden zijn toegestaan' : 'Enkel afbeeldingen zijn toegestaan' },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (looksLikePdf && !isPdf(buffer)) {
    return NextResponse.json({ error: 'Dit is geen geldig PDF-bestand' }, { status: 400 });
  }

  try {
    if (looksLikePdf) {
      return NextResponse.json({ url: await savePdf(buffer), kind: 'pdf' }, { status: 201 });
    }
    const url = await saveImage(buffer, isDocument ? 'document' : 'default');
    return NextResponse.json({ url, kind: 'image' }, { status: 201 });
  } catch (error) {
    console.error('Upload failed', error);
    const message = error instanceof Error && error.message.includes('UPLOAD_DIR')
      ? 'Opslagmap voor bestanden is niet ingesteld (UPLOAD_DIR)'
      : 'Bestand verwerken mislukt';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
