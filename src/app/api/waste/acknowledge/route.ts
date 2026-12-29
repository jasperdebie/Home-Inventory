import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { addDays, isDateKey } from '@/lib/waste/shared';
import { brusselsTodayKey } from '@/lib/waste/recycle-api';

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const date = body?.date;
  const fractionId = typeof body?.fractionId === 'string' ? body.fractionId.trim() : '';
  const acknowledged = body?.acknowledged !== false;

  if (!isDateKey(date) || !fractionId || fractionId.length > 100) {
    return NextResponse.json({ error: 'Ongeldige ophaling opgegeven' }, { status: 400 });
  }

  try {
    if (acknowledged) {
      await sql`
        INSERT INTO waste_acknowledgements (collection_date, fraction_id)
        VALUES (${date}::date, ${fractionId})
        ON CONFLICT (collection_date, fraction_id) DO NOTHING
      `;
      // Oude afvink-records ouder dan 14 dagen opruimen zodat de tabel klein blijft.
      const cleanupBefore = addDays(brusselsTodayKey(), -14);
      await sql`DELETE FROM waste_acknowledgements WHERE collection_date < ${cleanupBefore}::date`;
    } else {
      await sql`
        DELETE FROM waste_acknowledgements
        WHERE collection_date = ${date}::date AND fraction_id = ${fractionId}
      `;
    }
    return NextResponse.json({ ok: true, date, fractionId, acknowledged });
  } catch (error) {
    console.error('Acknowledge waste failed', error);
    return NextResponse.json({ error: 'Status opslaan mislukt' }, { status: 500 });
  }
}
