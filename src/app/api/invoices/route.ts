import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { parseInvoiceInput } from '@/lib/invoices/validate';
import { findInvoice, findInvoices, replaceInvoiceFiles } from '@/lib/invoices/queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findInvoices());
  } catch (error) {
    console.error('Invoices query failed', error);
    return NextResponse.json({ error: 'Facturen laden mislukt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const parsed = parseInvoiceInput(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  try {
    const id = await sql.begin(async (tx) => {
      const [row] = await tx`
        INSERT INTO invoices (title, store, purchase_date, warranty_months, warranty_until, warranty_until_manual)
        VALUES (${v.title}, ${v.store}, ${v.purchase_date}, ${v.warranty_months}, ${v.warranty_until}, ${v.warranty_until_manual})
        RETURNING id
      `;
      await replaceInvoiceFiles(tx,row.id as string, v.files);
      return row.id as string;
    });
    return NextResponse.json(await findInvoice(id), { status: 201 });
  } catch (error) {
    console.error('Create invoice failed', error);
    return NextResponse.json({ error: 'Factuur opslaan mislukt' }, { status: 500 });
  }
}
