import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseSpiritInput } from '@/lib/spirits/validate';
import { findSpirit, findSpirits } from '@/lib/spirits/queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findSpirits());
  } catch (error) {
    console.error('Spirits query failed', error);
    return NextResponse.json({ error: 'Whisky & Rum overzicht laden mislukt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const parsed = parseSpiritInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const s = parsed.value;

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO spirits (
        name, distillery, category, style, country, status, fill_level,
        age_years, abv, volume_cl, price_eur, shop, rating, tasted_at,
        tasting_notes, photo_url
      )
      VALUES (
        ${s.name}, ${s.distillery}, ${s.category}, ${s.style}, ${s.country}, ${s.status}, ${s.fill_level},
        ${s.age_years}, ${s.abv}, ${s.volume_cl}, ${s.price_eur}, ${s.shop}, ${s.rating}, ${s.tasted_at},
        ${s.tasting_notes}, ${s.photo_url}
      )
      RETURNING id
    `;
    return NextResponse.json(await findSpirit(row.id), { status: 201 });
  } catch (error) {
    console.error('Create spirit failed', error);
    return NextResponse.json({ error: 'Fles opslaan mislukt' }, { status: 500 });
  }
}
