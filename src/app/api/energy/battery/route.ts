import { NextRequest, NextResponse } from 'next/server';
import { DOD_MAX, DOD_MIN, ENERGY_ENTITIES } from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 12000;
const MAX_DOD_ATTEMPTS = 2;
const BUFFER_CHARGE_WATTS = 900;

async function callHaService(
  url: string,
  token: string,
  domain: string,
  service: string,
  payload: Record<string, unknown>,
): Promise<Response> {
  return fetch(`${url}/api/services/${domain}/${service}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export async function POST(request: NextRequest) {
  const url = process.env.HA_URL?.replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  if (!url || !token) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  let body: { dodPercent?: unknown; bufferCharge?: unknown };
  try {
    body = (await request.json()) as { dodPercent?: unknown; bufferCharge?: unknown };
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON-body' }, { status: 400 });
  }

  // 1. Handmatig piekbuffer bijladen starten of stoppen via Modbus TCP (rotsvast).
  if (typeof body.bufferCharge === 'boolean') {
    try {
      if (body.bufferCharge) {
        const s1 = await callHaService(url, token, 'switch', 'turn_on', {
          entity_id: ENERGY_ENTITIES.batteryModbusControl,
        });
        if (!s1.ok) throw new Error(`rs485_control_mode status ${s1.status}`);

        const s2 = await callHaService(url, token, 'number', 'set_value', {
          entity_id: ENERGY_ENTITIES.batterySetChargePower,
          value: BUFFER_CHARGE_WATTS,
        });
        if (!s2.ok) throw new Error(`set_charge_power status ${s2.status}`);

        const s3 = await callHaService(url, token, 'select', 'select_option', {
          entity_id: ENERGY_ENTITIES.batteryForceMode,
          option: 'charge',
        });
        if (!s3.ok) throw new Error(`force_mode status ${s3.status}`);

        return NextResponse.json({ ok: true, bufferCharge: true, watts: BUFFER_CHARGE_WATTS });
      }

      // Stoppen met bijladen → terug naar normale werking.
      await callHaService(url, token, 'select', 'select_option', {
        entity_id: ENERGY_ENTITIES.batteryForceMode,
        option: 'standby',
      });
      await callHaService(url, token, 'number', 'set_value', {
        entity_id: ENERGY_ENTITIES.batterySetChargePower,
        value: 0,
      });
      const off = await callHaService(url, token, 'switch', 'turn_off', {
        entity_id: ENERGY_ENTITIES.batteryModbusControl,
      });
      if (!off.ok) throw new Error(`rs485_control_mode off status ${off.status}`);

      return NextResponse.json({ ok: true, bufferCharge: false });
    } catch (error) {
      console.error('Modbus piekbuffer schakelen mislukt', error);
      return NextResponse.json({ error: 'Modbus-sturing naar Marstek mislukt' }, { status: 502 });
    }
  }

  // 2. Depth of Discharge (reserve) instellen via Marstek Local (met 1x retry tegen UDP-verlies).
  const dod = Number(body.dodPercent);
  if (!Number.isInteger(dod) || dod < DOD_MIN || dod > DOD_MAX) {
    return NextResponse.json(
      { error: `dodPercent moet een geheel getal tussen ${DOD_MIN} en ${DOD_MAX} zijn` },
      { status: 400 },
    );
  }

  let lastStatus: number | null = null;
  for (let attempt = 1; attempt <= MAX_DOD_ATTEMPTS; attempt++) {
    try {
      const res = await callHaService(url, token, 'number', 'set_value', {
        entity_id: ENERGY_ENTITIES.batteryDod,
        value: dod,
      });
      if (res.ok) {
        return NextResponse.json({ ok: true, dodPercent: dod });
      }
      lastStatus = res.status;
    } catch (error) {
      console.error(`Marstek DoD poging ${attempt} mislukt`, error);
    }

    if (attempt < MAX_DOD_ATTEMPTS) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  return NextResponse.json(
    {
      error: lastStatus
        ? `Marstek reageerde niet (HA status ${lastStatus}) — probeer het opnieuw`
        : 'Kan de batterij niet bereiken via Home Assistant',
    },
    { status: 502 },
  );
}
