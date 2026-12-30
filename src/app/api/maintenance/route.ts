import { NextResponse } from 'next/server';
import { findMaintenanceSnapshot } from '@/lib/maintenance/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await findMaintenanceSnapshot(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Maintenance snapshot query failed', error);
    return NextResponse.json({ error: 'Woningonderhoud laden mislukt' }, { status: 500 });
  }
}
