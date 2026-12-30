import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { addMonths } from '@/lib/maintenance/shared';
import { isUuid, parseMaintenanceLogInput } from '@/lib/maintenance/validate';
import { findMaintenanceItem } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Onderhoudsitem niet gevonden' }, { status: 404 });
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  const parsed = parseMaintenanceLogInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const current = await findMaintenanceItem(id);
    if (!current) return notFound();

    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO maintenance_logs (item_id, done_date, provider, cost_eur, invoice_id, photo_url, notes)
        VALUES (${id}, ${v.done_date}, ${v.provider}, ${v.cost_eur}, ${v.invoice_id}, ${v.photo_url}, ${v.notes})
      `;

      // Werk laatste uitvoerdatum en volgende vervaldatum automatisch bij als dit de recentste beurt is.
      if (!current.last_done_date || v.done_date >= current.last_done_date) {
        const nextDue = addMonths(v.done_date, current.interval_months);
        await tx`
          UPDATE maintenance_items SET
            last_done_date = ${v.done_date},
            next_due_date = ${nextDue},
            provider = COALESCE(${v.provider}, provider)
          WHERE id = ${id}
        `;
      }
    });

    return NextResponse.json(await findMaintenanceItem(id), { status: 201 });
  } catch (error) {
    console.error('Create maintenance log failed', error);
    return NextResponse.json({ error: 'Onderhoudsbeurt opslaan mislukt' }, { status: 500 });
  }
}
