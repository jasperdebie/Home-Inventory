import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyHouseProjectPatch, isUuid } from '@/lib/maintenance/validate';
import { deleteMaintenancePhotos, findHouseProject } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Klusje niet gevonden' }, { status: 404 });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findHouseProject(id);
    if (!current) return notFound();

    const parsed = applyHouseProjectPatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { input: v, removedPhotoUrls } = parsed.value;

    await sql`
      UPDATE house_projects SET
        home_id = ${v.home_id},
        title = ${v.title},
        area = ${v.area},
        status = ${v.status},
        priority = ${v.priority},
        estimated_cost_eur = ${v.estimated_cost_eur},
        actual_cost_eur = ${v.actual_cost_eur},
        target_date = ${v.target_date},
        invoice_id = ${v.invoice_id},
        notes = ${v.notes},
        photos = ${JSON.stringify(v.photos)}::jsonb
      WHERE id = ${id}
    `;
    await deleteMaintenancePhotos(removedPhotoUrls);
    return NextResponse.json(await findHouseProject(id));
  } catch (error) {
    console.error('Update house project failed', error);
    return NextResponse.json({ error: 'Klusje opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  try {
    const current = await findHouseProject(id);
    if (!current) return notFound();
    await sql`DELETE FROM house_projects WHERE id = ${id}`;
    await deleteMaintenancePhotos(current.photos.map((p) => p.url));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete house project failed', error);
    return NextResponse.json({ error: 'Klusje verwijderen mislukt' }, { status: 500 });
  }
}
