import { NextResponse } from 'next/server';
import { findStores } from '@/lib/invoices/queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    return NextResponse.json(await findStores());
  } catch (error) {
    console.error('Invoice stores query failed', error);
    return NextResponse.json({ error: 'Winkels laden mislukt' }, { status: 500 });
  }
}
