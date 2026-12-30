import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseVoucherInput } from '@/lib/vouchers/validate';
import { findVoucher, findVouchers } from '@/lib/vouchers/queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findVouchers());
  } catch (error) {
    console.error('Vouchers query failed', error);
    return NextResponse.json({ error: 'Kadobonnen laden mislukt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const parsed = parseVoucherInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO vouchers (
        store, title, initial_amount_eur, remaining_amount_eur, code, pin,
        owner, received_from, received_date, expires_at, status, notes, files
      )
      VALUES (
        ${v.store}, ${v.title}, ${v.initial_amount_eur}, ${v.remaining_amount_eur}, ${v.code}, ${v.pin},
        ${v.owner}, ${v.received_from}, ${v.received_date}, ${v.expires_at}, ${v.status}, ${v.notes},
        ${JSON.stringify(v.files)}::jsonb
      )
      RETURNING id
    `;
    return NextResponse.json(await findVoucher(row.id), { status: 201 });
  } catch (error) {
    console.error('Create voucher failed', error);
    return NextResponse.json({ error: 'Kadobon opslaan mislukt' }, { status: 500 });
  }
}
