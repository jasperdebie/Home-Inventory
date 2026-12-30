import { NextRequest, NextResponse } from 'next/server';
import { openDriveDownloadStream } from '@/lib/drive';
import { isValidDriveFileId, parseHttpRange } from '@/lib/travel-videos/shared';
import { findAuthorizedDriveVideo } from '@/lib/travel-videos/queries';
import { prewarmVideoCache, readCachedVideoRange, VIDEO_CHUNK_BYTES } from '@/lib/travel-videos/cache';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

function resolveVideoContentType(mimeType: string | undefined, fileName: string): string {
  if (mimeType && mimeType.startsWith('video/')) return mimeType;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  return 'video/mp4';
}

export async function HEAD(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidDriveFileId(id)) return new NextResponse(null, { status: 400 });

  try {
    const file = await findAuthorizedDriveVideo(id);
    if (!file) return new NextResponse(null, { status: 404 });
    const fileSize = Number(file.size ?? 0);
    return new NextResponse(null, {
      status: 200,
      headers: {
        'Content-Type': resolveVideoContentType(file.mimeType, file.name),
        'Content-Length': String(fileSize),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}

export async function GET(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidDriveFileId(id)) {
    return NextResponse.json({ error: 'Ongeldig video-ID' }, { status: 400 });
  }

  try {
    const file = await findAuthorizedDriveVideo(id);
    if (!file) {
      return NextResponse.json({ error: 'Filmpje niet gevonden' }, { status: 404 });
    }

    const contentType = resolveVideoContentType(file.mimeType, file.name);
    const fileSize = Number(file.size ?? 0);
    const isDownload = request.nextUrl.searchParams.get('download') === '1';

    if (isDownload) {
      const upstream = await openDriveDownloadStream(id);
      if (!upstream.ok || !upstream.body) {
        return NextResponse.json({ error: 'Downloaden uit Google Drive mislukt' }, { status: 502 });
      }
      const safeName = file.name.replace(/["\\\r\n]/g, '_');
      const headers: Record<string, string> = {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'X-Content-Type-Options': 'nosniff',
      };
      if (fileSize > 0) headers['Content-Length'] = String(fileSize);
      return new NextResponse(upstream.body, { status: 200, headers });
    }

    if (fileSize <= 0) {
      return NextResponse.json({ error: 'Bestandsgrootte onbekend' }, { status: 502 });
    }

    const rangeHeader = request.headers.get('range');
    const parsed = parseHttpRange(rangeHeader, fileSize, VIDEO_CHUNK_BYTES);
    if (parsed === 'invalid') {
      return new NextResponse(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` },
      });
    }

    const chunk = await readCachedVideoRange(id, fileSize, parsed.start, parsed.end);
    const actualEnd = parsed.start + chunk.length - 1;

    return new NextResponse(new Uint8Array(chunk), {
      status: 206,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(chunk.length),
        'Content-Range': `bytes ${parsed.start}-${actualEnd}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    console.error('Travel video stream failed', error);
    return NextResponse.json({ error: 'Video streamen mislukt' }, { status: 502 });
  }
}

/** Warmt op verzoek de eerste 16 MB op de server alvast op voor extra vlotte start. */
export async function POST(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidDriveFileId(id)) {
    return NextResponse.json({ error: 'Ongeldig video-ID' }, { status: 400 });
  }
  try {
    const file = await findAuthorizedDriveVideo(id);
    if (!file) return NextResponse.json({ error: 'Filmpje niet gevonden' }, { status: 404 });
    const fileSize = Number(file.size ?? 0);
    if (fileSize <= 0) return NextResponse.json({ ok: true, prewarmedBytes: 0 });
    const prewarmedBytes = await prewarmVideoCache(id, fileSize, 4);
    return NextResponse.json({ ok: true, prewarmedBytes });
  } catch (error) {
    console.error('Prewarm travel video failed', error);
    return NextResponse.json({ error: 'Vooruitbufferen mislukt' }, { status: 502 });
  }
}
