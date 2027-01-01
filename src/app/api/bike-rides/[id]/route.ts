import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyBikeRidePatch, isUuid } from '@/lib/bike-rides/validate';
import { findBikeRide } from '@/lib/bike-rides/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Rit niet gevonden' }, { status: 404 });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findBikeRide(id);
    if (!current) return notFound();

    const parsed = applyBikeRidePatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const v = parsed.value;

    await sql`
      UPDATE bike_rides SET
        ride_date = ${v.ride_date},
        person = ${v.person},
        distance_km = ${v.distance_km},
        rate_eur_per_km = ${v.rate_eur_per_km},
        notes = ${v.notes}
      WHERE id = ${id}
    `;
    return NextResponse.json(await findBikeRide(id));
  } catch (error) {
    console.error('Update bike ride failed', error);
    return NextResponse.json({ error: 'Rit opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const rows = await sql`DELETE FROM bike_rides WHERE id = ${id} RETURNING id`;
    if (rows.length === 0) return notFound();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete bike ride failed', error);
    return NextResponse.json({ error: 'Rit verwijderen mislukt' }, { status: 500 });
  }
}
