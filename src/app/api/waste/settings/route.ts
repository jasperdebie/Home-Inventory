import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { clearWasteCache } from '@/lib/waste/recycle-api';
import { parseWasteSettingsInput } from '@/lib/waste/shared';

export async function PUT(request: NextRequest) {
  const parsed = parseWasteSettingsInput(await request.json().catch(() => null));
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const s = parsed.value;

  try {
    await sql`
      INSERT INTO waste_settings (
        id, zipcode_id, postal_code, city_name, street_id, street_name, house_number, morning_cutoff_hour, updated_at
      )
      VALUES (
        1, ${s.zipcode_id}, ${s.postal_code}, ${s.city_name}, ${s.street_id}, ${s.street_name}, ${s.house_number}, ${s.morning_cutoff_hour}, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        zipcode_id = EXCLUDED.zipcode_id,
        postal_code = EXCLUDED.postal_code,
        city_name = EXCLUDED.city_name,
        street_id = EXCLUDED.street_id,
        street_name = EXCLUDED.street_name,
        house_number = EXCLUDED.house_number,
        morning_cutoff_hour = EXCLUDED.morning_cutoff_hour,
        updated_at = NOW()
    `;
    clearWasteCache();
    return NextResponse.json(s);
  } catch (error) {
    console.error('Save waste settings failed', error);
    return NextResponse.json({ error: 'Afvalinstellingen opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await sql`DELETE FROM waste_settings WHERE id = 1`;
    clearWasteCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete waste settings failed', error);
    return NextResponse.json({ error: 'Afvalinstellingen verwijderen mislukt' }, { status: 500 });
  }
}
