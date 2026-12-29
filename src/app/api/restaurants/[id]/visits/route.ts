import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { isUuid, parseVisitInput } from '@/lib/restaurants/validate';
import { findRestaurant, replaceVisitDishes } from '@/lib/restaurants/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Restaurant niet gevonden' }, { status: 404 });
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  const parsed = parseVisitInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const current = await findRestaurant(id);
    if (!current) return notFound();

    await sql.begin(async (tx) => {
      const [visit] = await tx`
        INSERT INTO restaurant_visits (restaurant_id, visit_date, notes)
        VALUES (${id}, ${v.visit_date}, ${v.notes})
        RETURNING id
      `;
      await replaceVisitDishes(tx, visit.id as string, v.dishes);
      // Een bezoek loggen op een verlanglijst-restaurant zet het automatisch op 'bezocht'.
      if (current.status === 'wishlist') {
        await tx`UPDATE restaurants SET status = 'visited' WHERE id = ${id}`;
      }
    });

    return NextResponse.json(await findRestaurant(id), { status: 201 });
  } catch (error) {
    console.error('Create restaurant visit failed', error);
    return NextResponse.json({ error: 'Bezoek opslaan mislukt' }, { status: 500 });
  }
}
