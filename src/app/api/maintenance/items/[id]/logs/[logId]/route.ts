import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { isUuid } from '@/lib/maintenance/validate';
import { deleteMaintenancePhotos, findMaintenanceItem } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string; logId: string }> };

function notFound() {
  return NextResponse.json({ error: 'Logboekitem niet gevonden' }, { status: 404 });
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id, logId } = await params;
  if (!isUuid(id) || !isUuid(logId)) return notFound();

  try {
    const rows = await sql<{ photo_url: string | null }[]>`
      DELETE FROM maintenance_logs
      WHERE id = ${logId} AND item_id = ${id}
      RETURNING photo_url
    `;
    if (rows.length === 0) return notFound();
    await deleteMaintenancePhotos(rows.map((r) => r.photo_url));
    return NextResponse.json(await findMaintenanceItem(id));
  } catch (error) {
    console.error('Delete maintenance log failed', error);
    return NextResponse.json({ error: 'Logboekitem verwijderen mislukt' }, { status: 500 });
  }
}
