import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { geocodeRestaurant } from '@/lib/restaurants/geocode';
import { findRestaurants } from '@/lib/restaurants/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Zoekt ontbrekende GPS-coördinaten op voor bestaande restaurants met een ingevulde stad (max. 15 per keer). */
export async function POST() {
  try {
    const missing = await sql<{ id: string; name: string; city: string }[]>`
      SELECT id, name, city
      FROM restaurants
      WHERE (latitude IS NULL OR longitude IS NULL)
        AND city IS NOT NULL
        AND TRIM(city) <> ''
      ORDER BY created_at DESC
      LIMIT 15
    `;

    let updated = 0;
    for (let i = 0; i < missing.length; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1100));
      const r = missing[i];
      const geo = await geocodeRestaurant(r.name, r.city);
      if (geo) {
        await sql`
          UPDATE restaurants
          SET latitude = ${geo.latitude}, longitude = ${geo.longitude}
          WHERE id = ${r.id}
        `;
        updated++;
      }
    }

    const restaurants = await findRestaurants();
    return NextResponse.json({ updated, remaining: Math.max(0, missing.length - updated), restaurants });
  } catch (error) {
    console.error('Geocode missing restaurants failed', error);
    return NextResponse.json({ error: 'Locaties opzoeken mislukt' }, { status: 500 });
  }
}
