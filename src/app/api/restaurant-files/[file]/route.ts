import { NextRequest, NextResponse } from 'next/server';
import { downloadFromDrive } from '@/lib/drive';
import { RESTAURANT_DRIVE_FILE_PATTERN } from '@/lib/restaurants/shared';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const match = RESTAURANT_DRIVE_FILE_PATTERN.exec(file);
  if (!match) return NextResponse.json({ error: 'Foto niet gevonden' }, { status: 404 });

  try {
    const data = await downloadFromDrive(match[1]);
    if (!data) return NextResponse.json({ error: 'Foto niet gevonden' }, { status: 404 });
    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': 'image/webp',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Restaurant Drive read failed', error);
    return NextResponse.json({ error: 'Foto laden mislukt' }, { status: 500 });
  }
}
