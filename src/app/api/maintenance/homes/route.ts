import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseMaintenanceHomeInput } from '@/lib/maintenance/validate';
import { findMaintenanceHome } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const parsed = parseMaintenanceHomeInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const [orderRow] = await sql<{ next_order: number }[]>`
      SELECT COALESCE(MAX(sort_order) + 1, 0)::int AS next_order FROM maintenance_homes
    `;
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO maintenance_homes (name, address, sort_order)
      VALUES (${v.name}, ${v.address}, ${orderRow?.next_order ?? 0})
      RETURNING id
    `;
    return NextResponse.json(await findMaintenanceHome(row.id), { status: 201 });
  } catch (error) {
    console.error('Create maintenance home failed', error);
    return NextResponse.json({ error: 'Woning opslaan mislukt' }, { status: 500 });
  }
}
