import { NextRequest, NextResponse } from 'next/server';
import { readUpload } from '@/lib/uploads';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> }
) {
  const { file } = await params;

  try {
    const data = await readUpload(file);
    if (!data) {
      return NextResponse.json({ error: 'Afbeelding niet gevonden' }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': 'image/webp',
        // UUID-bestandsnaam wijzigt nooit, dus lang cachen is veilig
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Upload read failed', error);
    return NextResponse.json({ error: 'Afbeelding laden mislukt' }, { status: 500 });
  }
}
