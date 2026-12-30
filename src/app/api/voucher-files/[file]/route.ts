import { NextRequest, NextResponse } from 'next/server';
import { downloadFromDrive } from '@/lib/drive';
import { VOUCHER_DRIVE_FILE_PATTERN } from '@/lib/vouchers/shared';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const match = VOUCHER_DRIVE_FILE_PATTERN.exec(file);
  if (!match) return NextResponse.json({ error: 'Bestand niet gevonden' }, { status: 404 });

  try {
    const data = await downloadFromDrive(match[1]);
    if (!data) return NextResponse.json({ error: 'Bestand niet gevonden' }, { status: 404 });
    const isPdfFile = match[2] === 'pdf';
    const headers: Record<string, string> = {
      'Content-Type': isPdfFile ? 'application/pdf' : 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=31536000, immutable',
    };
    if (isPdfFile) headers['Content-Disposition'] = `inline; filename="kadobon-${match[1]}.pdf"`;
    return new NextResponse(new Uint8Array(data), { headers });
  } catch (error) {
    console.error('Voucher Drive read failed', error);
    return NextResponse.json({ error: 'Bestand laden mislukt' }, { status: 500 });
  }
}
