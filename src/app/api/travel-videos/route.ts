import { NextRequest, NextResponse } from 'next/server';
import { findTravelVideosSnapshot } from '@/lib/travel-videos/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const fresh = request.nextUrl.searchParams.get('fresh') === '1';
  try {
    return NextResponse.json(await findTravelVideosSnapshot(fresh));
  } catch (error) {
    console.error('Travel videos query failed', error);
    return NextResponse.json({ error: 'Reisfilmpjes uit Google Drive laden mislukt' }, { status: 502 });
  }
}
