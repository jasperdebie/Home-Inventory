import { NextRequest, NextResponse } from 'next/server';
import { downloadFromDrive } from '@/lib/drive';
import { MAINTENANCE_DOCUMENT_TYPES, MAINTENANCE_DRIVE_FILE_PATTERN } from '@/lib/maintenance/shared';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const match = MAINTENANCE_DRIVE_FILE_PATTERN.exec(file);
  if (!match) return NextResponse.json({ error: 'Foto niet gevonden' }, { status: 404 });

  try {
    const data = await downloadFromDrive(match[1]);
    if (!data) return NextResponse.json({ error: 'Foto niet gevonden' }, { status: 404 });
    const ext = match[2];
    const isImage = ext === 'webp';
    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': isImage ? 'image/webp' : MAINTENANCE_DOCUMENT_TYPES[ext],
        ...(isImage
          ? {}
          : { 'Content-Disposition': `${ext === 'pdf' ? 'inline' : 'attachment'}; filename="bijlage.${ext}"` }),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('Maintenance Drive read failed', error);
    return NextResponse.json({ error: 'Foto laden mislukt' }, { status: 500 });
  }
}
