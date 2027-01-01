import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseBikeRideInput } from '@/lib/bike-rides/validate';
import { findBikeRide, findBikeRides } from '@/lib/bike-rides/queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findBikeRides());
  } catch (error) {
    console.error('Bike rides query failed', error);
    return NextResponse.json({ error: 'Ritten laden mislukt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const parsed = parseBikeRideInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO bike_rides (ride_date, person, distance_km, rate_eur_per_km, notes)
      VALUES (${v.ride_date}, ${v.person}, ${v.distance_km}, ${v.rate_eur_per_km}, ${v.notes})
      RETURNING id
    `;
    return NextResponse.json(await findBikeRide(row.id), { status: 201 });
  } catch (error) {
    console.error('Create bike ride failed', error);
    return NextResponse.json({ error: 'Rit opslaan mislukt' }, { status: 500 });
  }
}
