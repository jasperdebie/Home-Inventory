import { NextRequest, NextResponse } from 'next/server';
import { downloadFromDrive } from '@/lib/drive';
import { DRIVE_FILE_PATTERN } from '@/lib/invoices/shared';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const match = DRIVE_FILE_PATTERN.exec(file);
  if (!match) return NextResponse.json({ error: 'Bestand niet gevonden' }, { status: 404 });

  try {
    const data = await downloadFromDrive(match[1]);
    if (!data) return NextResponse.json({ error: 'Bestand niet gevonden' }, { status: 404 });
    const isPdf = match[2] === 'pdf';
    const headers: Record<string, string> = {
      'Content-Type': isPdf ? 'application/pdf' : 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=31536000, immutable',
    };
    if (isPdf) headers['Content-Disposition'] = `inline; filename="factuur-${match[1]}.pdf"`;
    return new NextResponse(new Uint8Array(data), { headers });
  } catch (error) {
    console.error('Drive read failed', error);
    return NextResponse.json({ error: 'Bestand laden mislukt' }, { status: 500 });
  }
}
