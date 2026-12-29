import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { brusselsTodayKey, fetchWasteCollections } from '@/lib/waste/recycle-api';
import {
  DEFAULT_MORNING_CUTOFF_HOUR,
  wasteItemKey,
  type WasteCollection,
  type WasteSettings,
  type WasteSnapshot,
} from '@/lib/waste/shared';

export const dynamic = 'force-dynamic';

function isMissingTableError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === '42P01');
}

function rowToSettings(row: Record<string, unknown>): WasteSettings {
  return {
    zipcode_id: String(row.zipcode_id),
    postal_code: String(row.postal_code),
    city_name: String(row.city_name),
    street_id: String(row.street_id),
    street_name: String(row.street_name),
    house_number: String(row.house_number),
    morning_cutoff_hour: Number(row.morning_cutoff_hour ?? DEFAULT_MORNING_CUTOFF_HOUR),
  };
}

export async function GET() {
  let settings: WasteSettings | null = null;
  try {
    const [row] = await sql`
      SELECT zipcode_id, postal_code, city_name, street_id, street_name, house_number, morning_cutoff_hour
      FROM waste_settings
      WHERE id = 1
    `;
    if (row) settings = rowToSettings(row as Record<string, unknown>);
  } catch (error) {
    if (isMissingTableError(error)) {
      const empty: WasteSnapshot = {
        configured: false,
        settings: null,
        collections: [],
        fetchedAt: null,
        error: 'Afvaltabellen ontbreken nog in de databank (migratie 031_waste_calendar.sql).',
      };
      return NextResponse.json(empty);
    }
    console.error('Waste settings query failed', error);
    return NextResponse.json({ error: 'Afvalinstellingen laden mislukt' }, { status: 500 });
  }

  if (!settings) {
    const empty: WasteSnapshot = {
      configured: false,
      settings: null,
      collections: [],
      fetchedAt: null,
    };
    return NextResponse.json(empty);
  }

  const today = brusselsTodayKey();

  try {
    const [fetched, ackRows] = await Promise.all([
      fetchWasteCollections(settings, today),
      sql`
        SELECT TO_CHAR(collection_date, 'YYYY-MM-DD') AS collection_date, fraction_id
        FROM waste_acknowledgements
        WHERE collection_date >= ${today}::date
      `,
    ]);

    const ackSet = new Set<string>(
      ackRows.map((r) => `${String(r.collection_date)}::${String(r.fraction_id)}`),
    );

    const collections: WasteCollection[] = fetched.items.map((item) => ({
      ...item,
      acknowledged: ackSet.has(wasteItemKey(item)),
    }));

    const snapshot: WasteSnapshot = {
      configured: true,
      settings,
      collections,
      fetchedAt: fetched.fetchedAt,
      ...(fetched.staleError ? { error: fetched.staleError } : {}),
    };
    return NextResponse.json(snapshot);
  } catch (error) {
    console.error('Waste collections fetch failed', error);
    const fallback: WasteSnapshot = {
      configured: true,
      settings,
      collections: [],
      fetchedAt: null,
      error: 'Afvalkalender tijdelijk niet bereikbaar via Recycle!.',
    };
    return NextResponse.json(fallback);
  }
}
