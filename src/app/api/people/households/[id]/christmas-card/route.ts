import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { isValidCardYear } from '@/lib/people/shared';

type Ctx = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function notFound() {
  return NextResponse.json({ error: 'Huishouden niet gevonden' }, { status: 404 });
}

function badYear() {
  return NextResponse.json({ error: 'Ongeldig jaar' }, { status: 400 });
}

/** Markeer: kerstkaartje van dit huishouden ontvangen in {year}. Idempotent. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return notFound();
  const body = await request.json().catch(() => null);
  const year = typeof body === 'object' && body ? (body as { year?: unknown }).year : undefined;
  if (!isValidCardYear(year)) return badYear();

  try {
    await sql`
      INSERT INTO household_christmas_cards (household_id, year)
      VALUES (${id}, ${year})
      ON CONFLICT (household_id, year) DO NOTHING
    `;
    return NextResponse.json({ household_id: id, year });
  } catch (error) {
    if ((error as { code?: string }).code === '23503') return notFound();
    console.error('Save christmas card failed', error);
    return NextResponse.json({ error: 'Kerstkaartje opslaan mislukt' }, { status: 500 });
  }
}

/** Haal de markering weg: ?year=2026. */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return notFound();
  const year = Number(request.nextUrl.searchParams.get('year'));
  if (!isValidCardYear(year)) return badYear();

  try {
    await sql`DELETE FROM household_christmas_cards WHERE household_id = ${id} AND year = ${year}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete christmas card failed', error);
    return NextResponse.json({ error: 'Kerstkaartje verwijderen mislukt' }, { status: 500 });
  }
}
