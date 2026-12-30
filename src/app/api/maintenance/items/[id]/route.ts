import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyMaintenanceItemPatch, isUuid } from '@/lib/maintenance/validate';
import { deleteMaintenancePhotos, findMaintenanceItem } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Onderhoudsitem niet gevonden' }, { status: 404 });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findMaintenanceItem(id);
    if (!current) return notFound();

    const parsed = applyMaintenanceItemPatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { input: v, removedPhotoUrls } = parsed.value;

    await sql`
      UPDATE maintenance_items SET
        home_id = ${v.home_id},
        title = ${v.title},
        area = ${v.area},
        interval_months = ${v.interval_months},
        last_done_date = ${v.last_done_date},
        next_due_date = ${v.next_due_date},
        provider = ${v.provider},
        estimated_cost_eur = ${v.estimated_cost_eur},
        notes = ${v.notes},
        photo_url = ${v.photo_url}
      WHERE id = ${id}
    `;
    await deleteMaintenancePhotos(removedPhotoUrls);
    return NextResponse.json(await findMaintenanceItem(id));
  } catch (error) {
    console.error('Update maintenance item failed', error);
    return NextResponse.json({ error: 'Onderhoud opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  try {
    const current = await findMaintenanceItem(id);
    if (!current) return notFound();

    const photoUrls: (string | null)[] = [current.photo_url, ...current.logs.map((l) => l.photo_url)];
    await sql`DELETE FROM maintenance_items WHERE id = ${id}`;
    await deleteMaintenancePhotos(photoUrls);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete maintenance item failed', error);
    return NextResponse.json({ error: 'Onderhoud verwijderen mislukt' }, { status: 500 });
  }
}
