import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyVoucherPatch, isUuid } from '@/lib/vouchers/validate';
import { deleteVoucherFiles, findVoucher } from '@/lib/vouchers/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Kadobon niet gevonden' }, { status: 404 });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const v = await findVoucher(id);
    return v ? NextResponse.json(v) : notFound();
  } catch (error) {
    console.error('Voucher query failed', error);
    return NextResponse.json({ error: 'Kadobon laden mislukt' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findVoucher(id);
    if (!current) return notFound();

    const parsed = applyVoucherPatch(current, body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { input: v, removedFileUrls } = parsed.value;

    await sql`
      UPDATE vouchers SET
        store = ${v.store},
        title = ${v.title},
        initial_amount_eur = ${v.initial_amount_eur},
        remaining_amount_eur = ${v.remaining_amount_eur},
        code = ${v.code},
        pin = ${v.pin},
        owner = ${v.owner},
        received_from = ${v.received_from},
        received_date = ${v.received_date},
        expires_at = ${v.expires_at},
        status = ${v.status},
        notes = ${v.notes},
        files = ${JSON.stringify(v.files)}::jsonb
      WHERE id = ${id}
    `;
    await deleteVoucherFiles(removedFileUrls);
    return NextResponse.json(await findVoucher(id));
  } catch (error) {
    console.error('Update voucher failed', error);
    return NextResponse.json({ error: 'Kadobon opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();

  try {
    const current = await findVoucher(id);
    if (!current) return notFound();
    await sql`DELETE FROM vouchers WHERE id = ${id}`;
    await deleteVoucherFiles(current.files.map((f) => f.url));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete voucher failed', error);
    return NextResponse.json({ error: 'Kadobon verwijderen mislukt' }, { status: 500 });
  }
}
