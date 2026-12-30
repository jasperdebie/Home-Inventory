import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseMaintenanceItemInput } from '@/lib/maintenance/validate';
import { findMaintenanceItem } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const parsed = parseMaintenanceItemInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO maintenance_items (
        home_id, title, area, interval_months, last_done_date, next_due_date,
        provider, estimated_cost_eur, notes, photo_url
      )
      VALUES (
        ${v.home_id}, ${v.title}, ${v.area}, ${v.interval_months}, ${v.last_done_date}, ${v.next_due_date},
        ${v.provider}, ${v.estimated_cost_eur}, ${v.notes}, ${v.photo_url}
      )
      RETURNING id
    `;
    return NextResponse.json(await findMaintenanceItem(row.id), { status: 201 });
  } catch (error) {
    console.error('Create maintenance item failed', error);
    return NextResponse.json({ error: 'Onderhoud opslaan mislukt' }, { status: 500 });
  }
}
