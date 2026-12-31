import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyRestaurantPatch, isUuid } from '@/lib/restaurants/validate';
import { deleteRestaurantPhotos, findRestaurant } from '@/lib/restaurants/queries';
import { geocodeRestaurant } from '@/lib/restaurants/geocode';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Restaurant niet gevonden' }, { status: 404 });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const restaurant = await findRestaurant(id);
    return restaurant ? NextResponse.json(restaurant) : notFound();
  } catch (error) {
    console.error('Restaurant query failed', error);
    return NextResponse.json({ error: 'Restaurant laden mislukt' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findRestaurant(id);
    if (!current) return notFound();

    const parsed = applyRestaurantPatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const v = parsed.value;

    const coordsChangedExplicitly =
      v.latitude !== current.latitude || v.longitude !== current.longitude;
    const locationChanged = v.name !== current.name || v.city !== current.city;
    let latitude = v.latitude;
    let longitude = v.longitude;

    if (!coordsChangedExplicitly && v.city && (locationChanged || latitude === null || longitude === null)) {
      const geo = await geocodeRestaurant(v.name, v.city);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    await sql`
      UPDATE restaurants SET
        name = ${v.name},
        status = ${v.status},
        city = ${v.city},
        cuisine = ${v.cuisine},
        price_range = ${v.price_range},
        website = ${v.website},
        notes = ${v.notes},
        score_person_1 = ${v.score_person_1},
        score_person_2 = ${v.score_person_2},
        latitude = ${latitude},
        longitude = ${longitude}
      WHERE id = ${id}
    `;
    return NextResponse.json(await findRestaurant(id));
  } catch (error) {
    console.error('Update restaurant failed', error);
    return NextResponse.json({ error: 'Restaurant opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const photos = await sql<{ photo_url: string }[]>`
      SELECT d.photo_url
      FROM restaurant_dishes d
      JOIN restaurant_visits v ON v.id = d.visit_id
      WHERE v.restaurant_id = ${id} AND d.photo_url IS NOT NULL
    `;
    const rows = await sql`DELETE FROM restaurants WHERE id = ${id} RETURNING id`;
    if (rows.length === 0) return notFound();
    await deleteRestaurantPhotos(photos.map((p) => p.photo_url));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete restaurant failed', error);
    return NextResponse.json({ error: 'Restaurant verwijderen mislukt' }, { status: 500 });
  }
}
