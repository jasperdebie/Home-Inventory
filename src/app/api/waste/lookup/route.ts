import { NextRequest, NextResponse } from 'next/server';
import { searchStreets, searchZipcodes } from '@/lib/waste/recycle-api';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get('type');
  const q = request.nextUrl.searchParams.get('q') ?? '';

  try {
    if (type === 'zipcodes') {
      return NextResponse.json({ items: await searchZipcodes(q) });
    }
    if (type === 'streets') {
      const zipcodeId = request.nextUrl.searchParams.get('zipcodeId') ?? '';
      return NextResponse.json({ items: await searchStreets(zipcodeId, q) });
    }
    return NextResponse.json({ error: 'Ongeldig zoektype' }, { status: 400 });
  } catch (error) {
    console.error('Recycle lookup failed', error);
    return NextResponse.json({ error: 'Adres opzoeken via Recycle! mislukt' }, { status: 502 });
  }
}
