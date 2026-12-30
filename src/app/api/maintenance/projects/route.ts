import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseHouseProjectInput } from '@/lib/maintenance/validate';
import { findHouseProject } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const parsed = parseHouseProjectInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO house_projects (
        home_id, title, area, status, priority, estimated_cost_eur, actual_cost_eur,
        target_date, invoice_id, notes, photos
      )
      VALUES (
        ${v.home_id}, ${v.title}, ${v.area}, ${v.status}, ${v.priority}, ${v.estimated_cost_eur}, ${v.actual_cost_eur},
        ${v.target_date}, ${v.invoice_id}, ${v.notes}, ${JSON.stringify(v.photos)}::jsonb
      )
      RETURNING id
    `;
    return NextResponse.json(await findHouseProject(row.id), { status: 201 });
  } catch (error) {
    console.error('Create house project failed', error);
    return NextResponse.json({ error: 'Klusje opslaan mislukt' }, { status: 500 });
  }
}
