import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyVisitPatch, isUuid } from '@/lib/restaurants/validate';
import { deleteRestaurantPhotos, findRestaurant, findVisit, replaceVisitDishes } from '@/lib/restaurants/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string; visitId: string }> };

function notFound() {
  return NextResponse.json({ error: 'Bezoek niet gevonden' }, { status: 404 });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id, visitId } = await params;
  if (!isUuid(id) || !isUuid(visitId)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findVisit(id, visitId);
    if (!current) return notFound();

    const result = applyVisitPatch(current, body);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    const { input: v, removedPhotoUrls } = result.value;

    await sql.begin(async (tx) => {
      await tx`
        UPDATE restaurant_visits SET
          visit_date = ${v.visit_date},
          notes = ${v.notes}
        WHERE id = ${visitId} AND restaurant_id = ${id}
      `;
      await replaceVisitDishes(tx, visitId, v.dishes);
    });

    await deleteRestaurantPhotos(removedPhotoUrls);
    return NextResponse.json(await findRestaurant(id));
  } catch (error) {
    console.error('Update restaurant visit failed', error);
    return NextResponse.json({ error: 'Bezoek opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id, visitId } = await params;
  if (!isUuid(id) || !isUuid(visitId)) return notFound();

  try {
    const photos = await sql<{ photo_url: string }[]>`
      SELECT photo_url FROM restaurant_dishes
      WHERE visit_id = ${visitId} AND photo_url IS NOT NULL
    `;
    const rows = await sql`
      DELETE FROM restaurant_visits
      WHERE id = ${visitId} AND restaurant_id = ${id}
      RETURNING id
    `;
    if (rows.length === 0) return notFound();
    await deleteRestaurantPhotos(photos.map((p) => p.photo_url));
    return NextResponse.json(await findRestaurant(id));
  } catch (error) {
    console.error('Delete restaurant visit failed', error);
    return NextResponse.json({ error: 'Bezoek verwijderen mislukt' }, { status: 500 });
  }
}
