import { NextRequest, NextResponse } from 'next/server';
import { ENERGY_ENTITIES, MAX_DISCHARGE_MAX_W, MAX_DISCHARGE_MIN_W } from '@/lib/energy/shared';
import { MARSTEK_REG, MARSTEK_VAL, writeMarstekRegistersDirect } from '@/lib/energy/marstek-modbus';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const TIMEOUT_MS = 12000;
const BUFFER_CHARGE_WATTS = 800;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function getHaEntityState(url: string, token: string, entityId: string): Promise<string | null> {
  const res = await fetch(`${url}/api/states/${entityId}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { state?: string };
  return typeof body.state === 'string' ? body.state : null;
}

function isAvailable(state: string | null): boolean {
  return state !== null && state !== 'unavailable' && state !== 'unknown';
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

  // 1. Handmatig piekbuffer bijladen starten of stoppen via Modbus TCP (HA eerst, anders direct Modbus met 6,5s timeout).
  if (typeof body.bufferCharge === 'boolean') {
    try {
      const haAvailable = isAvailable(await getHaEntityState(url, token, ENERGY_ENTITIES.batteryModbusControl).catch(() => null));

      if (body.bufferCharge) {
        if (haAvailable) {
          const s1 = await callHaService(url, token, 'switch', 'turn_on', {
            entity_id: ENERGY_ENTITIES.batteryModbusControl,
          });
          if (s1.ok) {
            await sleep(1500);
            await callHaService(url, token, 'number', 'set_value', {
              entity_id: ENERGY_ENTITIES.batterySetChargePower,
              value: BUFFER_CHARGE_WATTS,
            });
            await sleep(1000);
            await callHaService(url, token, 'select', 'select_option', {
              entity_id: ENERGY_ENTITIES.batteryForceMode,
              option: 'charge',
            });
            await sleep(1000);
            const ctrlState = await getHaEntityState(url, token, ENERGY_ENTITIES.batteryModbusControl);
            const forceState = await getHaEntityState(url, token, ENERGY_ENTITIES.batteryForceMode);
            if (ctrlState === 'on' && forceState === 'charge') {
              await callHaService(url, token, 'input_boolean', 'turn_on', {
                entity_id: ENERGY_ENTITIES.batteryBufferActive,
              }).catch(() => {});
              return NextResponse.json({ ok: true, bufferCharge: true, watts: BUFFER_CHARGE_WATTS, via: 'ha' });
            }
          }
        }

        // Directe Modbus TCP fallback met 6,5s timeout zodat trage V150-registers (42000) altijd doorkomen.
        await writeMarstekRegistersDirect(url, token, [
          { reg: MARSTEK_REG.RS485_CONTROL, value: MARSTEK_VAL.RS485_ON },
          { reg: MARSTEK_REG.SET_CHARGE_POWER, value: BUFFER_CHARGE_WATTS },
          { reg: MARSTEK_REG.FORCE_MODE, value: MARSTEK_VAL.FORCE_CHARGE },
        ]);
        await callHaService(url, token, 'input_boolean', 'turn_on', {
          entity_id: ENERGY_ENTITIES.batteryBufferActive,
        }).catch(() => {});
        return NextResponse.json({ ok: true, bufferCharge: true, watts: BUFFER_CHARGE_WATTS, via: 'direct' });
      }

      // Stoppen met bijladen → eerst auto-hervat uitschakelen zodat HA niet opnieuw opstart, daarna terug naar normale werking.
      await callHaService(url, token, 'input_boolean', 'turn_off', {
        entity_id: ENERGY_ENTITIES.batteryBufferActive,
      }).catch(() => {});
      if (haAvailable) {
        await callHaService(url, token, 'select', 'select_option', {
          entity_id: ENERGY_ENTITIES.batteryForceMode,
          option: 'standby',
        });
        await sleep(800);
        await callHaService(url, token, 'number', 'set_value', {
          entity_id: ENERGY_ENTITIES.batterySetChargePower,
          value: 0,
        });
        await sleep(800);
        const off = await callHaService(url, token, 'switch', 'turn_off', {
          entity_id: ENERGY_ENTITIES.batteryModbusControl,
        });
        await sleep(800);
        const ctrlState = await getHaEntityState(url, token, ENERGY_ENTITIES.batteryModbusControl);
        if (off.ok && ctrlState === 'off') {
          return NextResponse.json({ ok: true, bufferCharge: false, via: 'ha' });
        }
      }

      await writeMarstekRegistersDirect(url, token, [
        { reg: MARSTEK_REG.FORCE_MODE, value: MARSTEK_VAL.FORCE_STANDBY },
        { reg: MARSTEK_REG.SET_CHARGE_POWER, value: 0 },
        { reg: MARSTEK_REG.RS485_CONTROL, value: MARSTEK_VAL.RS485_OFF },
      ]);
      return NextResponse.json({ ok: true, bufferCharge: false, via: 'direct' });
    } catch (error) {
      console.error('Modbus piekbuffer schakelen mislukt', error);
      return NextResponse.json({ error: 'Modbus-sturing naar Marstek mislukt' }, { status: 502 });
    }
  }

  // 2. Max ontlaadvermogen (0..800 W) instellen via bekabelde Modbus TCP (HA eerst, anders direct Modbus).
  const watts = Number(body.maxDischargeW);
  if (!Number.isInteger(watts) || watts < MAX_DISCHARGE_MIN_W || watts > MAX_DISCHARGE_MAX_W || watts % 50 !== 0) {
    return NextResponse.json(
      { error: `maxDischargeW moet een veelvoud van 50 tussen ${MAX_DISCHARGE_MIN_W} en ${MAX_DISCHARGE_MAX_W} zijn` },
      { status: 400 },
    );
  }

  try {
    const haAvailable = isAvailable(
      await getHaEntityState(url, token, ENERGY_ENTITIES.batteryMaxDischargePower).catch(() => null),
    );
    if (haAvailable) {
      const res = await callHaService(url, token, 'number', 'set_value', {
        entity_id: ENERGY_ENTITIES.batteryMaxDischargePower,
        value: watts,
      });
      if (res.ok) {
        return NextResponse.json({ ok: true, maxDischargeW: watts, via: 'ha' });
      }
    }

    await writeMarstekRegistersDirect(url, token, [{ reg: MARSTEK_REG.MAX_DISCHARGE_POWER, value: watts }]);
    return NextResponse.json({ ok: true, maxDischargeW: watts, via: 'direct' });
  } catch (error) {
    console.error('Modbus max_discharge_power instellen mislukt', error);
    return NextResponse.json({ error: 'Kan de batterij niet bereiken via Modbus TCP' }, { status: 502 });
  }
}
