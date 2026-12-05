import { NextRequest, NextResponse } from 'next/server';
import { MAX_UPLOAD_BYTES, saveImage } from '@/lib/uploads';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let file: FormDataEntryValue | null;
  try {
    const form = await request.formData();
    file = form.get('file');
  } catch {
    return NextResponse.json({ error: 'Ongeldige upload' }, { status: 400 });
  }

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Geen bestand ontvangen' }, { status: 400 });
  }
  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Enkel afbeeldingen zijn toegestaan' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'Afbeelding is te groot (max 15 MB)' }, { status: 413 });
  }

  try {
    const url = await saveImage(Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ url }, { status: 201 });
  } catch (error) {
    console.error('Upload failed', error);
    const message = error instanceof Error && error.message.includes('UPLOAD_DIR')
      ? 'Opslagmap voor afbeeldingen is niet ingesteld (UPLOAD_DIR)'
      : 'Afbeelding verwerken mislukt';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
