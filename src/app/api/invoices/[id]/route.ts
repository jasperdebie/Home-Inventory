import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { applyInvoicePatch, isUuid } from '@/lib/invoices/validate';
import { deleteFilesFromDisk, findInvoice, replaceInvoiceFiles } from '@/lib/invoices/queries';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: 'Factuur niet gevonden' }, { status: 404 });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const invoice = await findInvoice(id);
    return invoice ? NextResponse.json(invoice) : notFound();
  } catch (error) {
    console.error('Invoice query failed', error);
    return NextResponse.json({ error: 'Factuur laden mislukt' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  const body = await request.json().catch(() => null);

  try {
    const current = await findInvoice(id);
    if (!current) return notFound();

    const result = applyInvoicePatch(current, body);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    const { input: v, removedUrls } = result.value;
    const filesChanged = typeof body === 'object' && body !== null && 'files' in body;

    await sql.begin(async (tx) => {
      await tx`
        UPDATE invoices SET
          title = ${v.title},
          store = ${v.store},
          purchase_date = ${v.purchase_date},
          warranty_months = ${v.warranty_months},
          warranty_until = ${v.warranty_until},
          warranty_until_manual = ${v.warranty_until_manual}
        WHERE id = ${id}
      `;
      if (filesChanged) await replaceInvoiceFiles(tx,id, v.files);
    });
    await deleteFilesFromDisk(removedUrls);
    return NextResponse.json(await findInvoice(id));
  } catch (error) {
    console.error('Update invoice failed', error);
    return NextResponse.json({ error: 'Factuur opslaan mislukt' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isUuid(id)) return notFound();
  try {
    const files = await sql<{ url: string }[]>`SELECT url FROM invoice_files WHERE invoice_id = ${id}`;
    const rows = await sql`DELETE FROM invoices WHERE id = ${id} RETURNING id`;
    if (rows.length === 0) return notFound();
    await deleteFilesFromDisk(files.map((f) => f.url));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Delete invoice failed', error);
    return NextResponse.json({ error: 'Factuur verwijderen mislukt' }, { status: 500 });
  }
}
