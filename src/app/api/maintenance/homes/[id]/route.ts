import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { isUuid, parseMaintenanceHomeInput } from '@/lib/maintenance/validate';
import { findMaintenanceHome } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Woning niet gevonden' }, { status: 404 });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const parsed = parseMaintenanceHomeInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const rows = await sql`
      UPDATE maintenance_homes SET
        name = ${v.name},
        address = ${v.address}
      WHERE id = ${id}
      RETURNING id
    `;
    if (rows.length === 0) return notFound();
    return NextResponse.json(await findMaintenanceHome(id));
  } catch (error) {
    console.error('Update maintenance home failed', error);
    return NextResponse.json({ error: 'Woning bijwerken mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const rows = await sql`DELETE FROM maintenance_homes WHERE id = ${id} RETURNING id`;
    if (rows.length === 0) return notFound();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete maintenance home failed', error);
    return NextResponse.json({ error: 'Woning verwijderen mislukt' }, { status: 500 });
  }
}
