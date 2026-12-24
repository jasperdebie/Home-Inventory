import { NextResponse } from 'next/server';
import { DAILY_COUNTERS, ENERGY_ENTITIES, type EnergyEntityKey, type EnergySnapshot } from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIME_ZONE = 'Europe/Brussels';
const TIMEOUT_MS = 8000;
// Zoekvenster na middernacht om een geldige beginstand te vinden (bv. als een sensor net 'unavailable' was).
const DAY_START_WINDOW_MS = 60 * 60 * 1000;

type HaState = { entity_id: string; state: string };
type DailyKey = (typeof DAILY_COUNTERS)[number];

let dayStartCache: { day: string; values: Record<DailyKey, number | null> } | null = null;

function haConfig() {
  const url = process.env.HA_URL?.replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  return url && token ? { url, token } : null;
}

async function haGet<T>(path: string): Promise<T> {
  const cfg = haConfig()!;
  const res = await fetch(`${cfg.url}${path}`, {
    headers: { Authorization: `Bearer ${cfg.token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Home Assistant antwoordde met ${res.status} op ${path.split('?')[0]}`);
  return res.json() as Promise<T>;
}

function toNumber(state: string | undefined): number | null {
  if (state === undefined || state.trim() === '') return null;
  const n = Number(state);
  return Number.isFinite(n) ? n : null;
}

// Middernacht in België, als UTC-tijdstip, onafhankelijk van de tijdzone van de server.
function startOfToday(now: Date): { day: string; start: Date } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const [y, m, d] = [get('year'), get('month'), get('day')];
  const localAsUtc = Date.UTC(y, m - 1, d, get('hour'), get('minute'), get('second'));
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { day, start: new Date(Date.UTC(y, m - 1, d) - offsetMs) };
}

async function dayStartValues(now: Date): Promise<Record<DailyKey, number | null>> {
  const { day, start } = startOfToday(now);
  if (dayStartCache?.day === day) return dayStartCache.values;

  const ids = DAILY_COUNTERS.map((k) => ENERGY_ENTITIES[k]);
  const end = new Date(start.getTime() + DAY_START_WINDOW_MS);
  const history = await haGet<HaState[][]>(
    `/api/history/period/${encodeURIComponent(start.toISOString())}` +
      `?filter_entity_id=${ids.join(',')}&end_time=${encodeURIComponent(end.toISOString())}` +
      '&minimal_response&no_attributes',
  );

  const byId = new Map<string, number | null>();
  for (const series of history) {
    const id = series[0]?.entity_id;
    if (!id) continue;
    const first = series.map((s) => toNumber(s.state)).find((n) => n !== null) ?? null;
    byId.set(id, first);
  }

  const values = Object.fromEntries(
    DAILY_COUNTERS.map((k) => [k, byId.get(ENERGY_ENTITIES[k]) ?? null]),
  ) as Record<DailyKey, number | null>;

  // Enkel cachen als alles gevonden is, anders volgende keer opnieuw proberen.
  if (Object.values(values).every((v) => v !== null)) dayStartCache = { day, values };
  return values;
}

function diff(current: number | null, start: number | null): number | null {
  if (current === null || start === null) return null;
  return Math.max(0, current - start);
}

export async function GET() {
  if (!haConfig()) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  try {
    const now = new Date();
    const [states, start] = await Promise.all([
      haGet<HaState[]>('/api/states'),
      dayStartValues(now).catch((error) => {
        console.error('Home Assistant history ophalen mislukt', error);
        return null;
      }),
    ]);

    const stateById = new Map(states.map((s) => [s.entity_id, s.state]));
    const value = (key: EnergyEntityKey) => toNumber(stateById.get(ENERGY_ENTITIES[key]));
    const today = (key: DailyKey) => diff(value(key), start?.[key] ?? null);

    const charging = value('batteryChargingPower');
    const discharging = value('batteryDischargingPower');
    const fallbackBatteryPower = charging !== null && discharging !== null ? discharging - charging : null;
    const whToKWh = (wh: number | null) => (wh === null ? null : wh / 1000);

    const snapshot: EnergySnapshot = {
      updatedAt: now.toISOString(),
      grid: {
        powerW: value('gridPower'),
        averageDemandW: value('gridAverageDemand'),
        peakMonthW: value('gridPeakMonth'),
        tariff: value('gridTariff'),
        importTodayKWh: today('gridImport'),
        exportTodayKWh: today('gridExport'),
      },
      gas: { todayM3: today('gas') },
      battery: {
        socPercent: value('batterySoc'),
        powerW: value('batteryNetPower') ?? fallbackBatteryPower,
        remainingKWh: whToKWh(value('batteryRemaining')),
        capacityKWh: whToKWh(value('batteryCapacity')),
        chargedTodayKWh: today('batteryCharged'),
        dischargedTodayKWh: today('batteryDischarged'),
      },
    };

    return NextResponse.json(snapshot);
  } catch (error) {
    console.error('Home Assistant ophalen mislukt', error);
    return NextResponse.json({ error: 'Home Assistant niet bereikbaar' }, { status: 502 });
  }
}
