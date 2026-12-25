import { NextRequest, NextResponse } from 'next/server';
import { ENERGY_ENTITIES, MAX_DISCHARGE_MAX_W, MAX_DISCHARGE_MIN_W } from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 12000;
const BUFFER_CHARGE_WATTS = 800;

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

  let body: { maxDischargeW?: unknown; bufferCharge?: unknown; carChargingHome?: unknown };
  try {
    body = (await request.json()) as { maxDischargeW?: unknown; bufferCharge?: unknown; carChargingHome?: unknown };
  } catch {
    return NextResponse.json({ error: 'Ongeldige JSON-body' }, { status: 400 });
  }

  // 0. Schakelaar "Auto aan het opladen (thuis)" aan/uit zetten in Home Assistant.
  if (typeof body.carChargingHome === 'boolean') {
    try {
      const service = body.carChargingHome ? 'turn_on' : 'turn_off';
      const res = await callHaService(url, token, 'input_boolean', service, {
        entity_id: ENERGY_ENTITIES.carChargingHome,
      });
      if (!res.ok) {
        return NextResponse.json({ error: `Home Assistant antwoordde met ${res.status}` }, { status: 502 });
      }
      return NextResponse.json({ ok: true, carChargingHome: body.carChargingHome });
    } catch (error) {
      console.error('Auto opladen schakelen mislukt', error);
      return NextResponse.json({ error: 'Kan Home Assistant niet bereiken' }, { status: 502 });
    }
  }

  // 1. Handmatig piekbuffer bijladen starten of stoppen via Modbus TCP.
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

  // 2. Max ontlaadvermogen (0..2500 W) instellen via bekabelde Modbus TCP.
  const watts = Number(body.maxDischargeW);
  if (!Number.isInteger(watts) || watts < MAX_DISCHARGE_MIN_W || watts > MAX_DISCHARGE_MAX_W || watts % 50 !== 0) {
    return NextResponse.json(
      { error: `maxDischargeW moet een veelvoud van 50 tussen ${MAX_DISCHARGE_MIN_W} en ${MAX_DISCHARGE_MAX_W} zijn` },
      { status: 400 },
    );
  }

  try {
    const res = await callHaService(url, token, 'number', 'set_value', {
      entity_id: ENERGY_ENTITIES.batteryMaxDischargePower,
      value: watts,
    });
    if (!res.ok) {
      return NextResponse.json({ error: `Home Assistant antwoordde met ${res.status}` }, { status: 502 });
    }
    return NextResponse.json({ ok: true, maxDischargeW: watts });
  } catch (error) {
    console.error('Modbus max_discharge_power instellen mislukt', error);
    return NextResponse.json({ error: 'Kan de batterij niet bereiken via Modbus TCP' }, { status: 502 });
  }
}
