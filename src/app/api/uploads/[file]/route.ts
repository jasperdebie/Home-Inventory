import { NextRequest, NextResponse } from 'next/server';
import { contentTypeFor, readUpload } from '@/lib/uploads';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> }
) {
  const { file } = await params;

  try {
    const data = await readUpload(file);
    if (!data) {
      return NextResponse.json({ error: 'Bestand niet gevonden' }, { status: 404 });
    }
    const headers: Record<string, string> = {
      'Content-Type': contentTypeFor(file),
      'X-Content-Type-Options': 'nosniff',
      // UUID-bestandsnaam wijzigt nooit, dus lang cachen is veilig
      'Cache-Control': 'private, max-age=31536000, immutable',
    };
    if (file.endsWith('.pdf')) headers['Content-Disposition'] = `inline; filename="factuur-${file}"`;
    return new NextResponse(new Uint8Array(data), { headers });
  } catch (error) {
    console.error('Upload read failed', error);
    return NextResponse.json({ error: 'Bestand laden mislukt' }, { status: 500 });
  }
}
