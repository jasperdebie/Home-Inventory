import { NextRequest, NextResponse } from 'next/server';
import { ENERGY_AUTOMATIONS } from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 8000;

export async function POST(request: NextRequest) {
  const url = process.env.HA_URL?.replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  if (!url || !token) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  let body: { key?: unknown; enabled?: unknown };
  try {
    body = (await request.json()) as { key?: unknown; enabled?: unknown };
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON-body' }, { status: 400 });
  }

  const def = ENERGY_AUTOMATIONS.find((a) => a.key === body.key);
  if (!def || typeof body.enabled !== 'boolean') {
    return NextResponse.json({ error: 'Ongeldige automatisering of status' }, { status: 400 });
  }

  const service = body.enabled ? 'turn_on' : 'turn_off';

  try {
    const res = await fetch(`${url}/api/services/automation/${service}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ entity_id: def.entityId }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      return NextResponse.json({ error: `Home Assistant antwoordde met ${res.status}` }, { status: 502 });
    }

    return NextResponse.json({ ok: true, key: def.key, enabled: body.enabled });
  } catch (error) {
    console.error('Automatisering schakelen mislukt', error);
    return NextResponse.json({ error: 'Kan Home Assistant niet bereiken' }, { status: 502 });
  }
}
