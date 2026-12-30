import { NextRequest, NextResponse } from 'next/server';
import { fetchDriveThumbnail } from '@/lib/drive';
import { isValidDriveFileId } from '@/lib/travel-videos/shared';
import { findAuthorizedDriveVideo } from '@/lib/travel-videos/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidDriveFileId(id)) return new NextResponse(null, { status: 400 });

  try {
    const file = await findAuthorizedDriveVideo(id);
    if (!file?.thumbnailLink) return new NextResponse(null, { status: 404 });
    const thumb = await fetchDriveThumbnail(file.thumbnailLink);
    if (!thumb) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(thumb.data), {
      headers: {
        'Content-Type': thumb.contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=86400',
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
