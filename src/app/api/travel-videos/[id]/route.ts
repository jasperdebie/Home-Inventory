import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { isValidDriveFileId } from '@/lib/travel-videos/shared';
import { parseTravelVideoMetaInput } from '@/lib/travel-videos/validate';
import { findAuthorizedDriveVideo } from '@/lib/travel-videos/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidDriveFileId(id)) {
    return NextResponse.json({ error: 'Ongeldig video-ID' }, { status: 400 });
  }

  const parsed = parseTravelVideoMetaInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const driveFile = await findAuthorizedDriveVideo(id);
    if (!driveFile) {
      return NextResponse.json({ error: 'Reisfilmpje niet gevonden in Google Drive' }, { status: 404 });
    }

    await sql`
      INSERT INTO travel_video_meta (drive_file_id, title, trip_date, location, description, updated_at)
      VALUES (${id}, ${v.title}, ${v.trip_date}, ${v.location}, ${v.description}, NOW())
      ON CONFLICT (drive_file_id) DO UPDATE SET
        title = EXCLUDED.title,
        trip_date = EXCLUDED.trip_date,
        location = EXCLUDED.location,
        description = EXCLUDED.description,
        updated_at = NOW()
    `;

    return NextResponse.json({ ok: true, id, ...v });
  } catch (error) {
    console.error('Update travel video meta failed', error);
    return NextResponse.json(
      { error: 'Gegevens opslaan mislukt (is migratie 037_travel_videos.sql uitgevoerd?)' },
      { status: 500 },
    );
  }
}
