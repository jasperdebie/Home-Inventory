import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applySpiritPatch, isUuid } from '@/lib/spirits/validate';
import { deleteSpiritPhoto, findSpirit } from '@/lib/spirits/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Fles niet gevonden' }, { status: 404 });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const spirit = await findSpirit(id);
    return spirit ? NextResponse.json(spirit) : notFound();
  } catch (error) {
    console.error('Spirit query failed', error);
    return NextResponse.json({ error: 'Fles laden mislukt' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findSpirit(id);
    if (!current) return notFound();

    const parsed = applySpiritPatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { input: s, removedPhotoUrl } = parsed.value;

    await sql`
      UPDATE spirits SET
        name = ${s.name},
        distillery = ${s.distillery},
        category = ${s.category},
        style = ${s.style},
        country = ${s.country},
        status = ${s.status},
        fill_level = ${s.fill_level},
        age_years = ${s.age_years},
        abv = ${s.abv},
        volume_cl = ${s.volume_cl},
        price_eur = ${s.price_eur},
        shop = ${s.shop},
        rating = ${s.rating},
        tasted_at = ${s.tasted_at},
        tasting_notes = ${s.tasting_notes},
        photo_url = ${s.photo_url},
        updated_at = NOW()
      WHERE id = ${id}
    `;
    await deleteSpiritPhoto(removedPhotoUrl);
    return NextResponse.json(await findSpirit(id));
  } catch (error) {
    console.error('Update spirit failed', error);
    return NextResponse.json({ error: 'Fles opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  try {
    const current = await findSpirit(id);
    if (!current) return notFound();
    await sql`DELETE FROM spirits WHERE id = ${id}`;
    await deleteSpiritPhoto(current.photo_url);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete spirit failed', error);
    return NextResponse.json({ error: 'Fles verwijderen mislukt' }, { status: 500 });
  }
}
