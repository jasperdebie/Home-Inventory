import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseRestaurantInput } from '@/lib/restaurants/validate';
import { findRestaurant, findRestaurants } from '@/lib/restaurants/queries';
import { geocodeRestaurant } from '@/lib/restaurants/geocode';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findRestaurants());
  } catch (error) {
    console.error('Restaurants query failed', error);
    return NextResponse.json({ error: 'Restaurants laden mislukt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const parsed = parseRestaurantInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  let latitude = v.latitude;
  let longitude = v.longitude;
  if ((latitude === null || longitude === null) && v.city) {
    const geo = await geocodeRestaurant(v.name, v.city);
    if (geo) {
      latitude = geo.latitude;
      longitude = geo.longitude;
    }
  }

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO restaurants (
        name, status, city, cuisine, price_range, website, notes,
        score_person_1, score_person_2, latitude, longitude
      )
      VALUES (
        ${v.name}, ${v.status}, ${v.city}, ${v.cuisine}, ${v.price_range}, ${v.website}, ${v.notes},
        ${v.score_person_1}, ${v.score_person_2}, ${latitude}, ${longitude}
      )
      RETURNING id
    `;
    return NextResponse.json(await findRestaurant(row.id), { status: 201 });
  } catch (error) {
    console.error('Create restaurant failed', error);
    return NextResponse.json({ error: 'Restaurant opslaan mislukt' }, { status: 500 });
  }
}
