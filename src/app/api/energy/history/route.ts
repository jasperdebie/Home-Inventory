import { NextResponse } from 'next/server';
import {
  computeBaseloadSummary,
  computeQuarterPeaksFromFiveMin,
  ENERGY_ENTITIES,
  ENERGY_TARIFFS,
  getOfficialCregTariff,
  MIN_CAPACITY_PEAK_W,
  type DailyHistoryPoint,
  type EnergyHistorySnapshot,
  type EvMonthlySummary,
  type HourlyHistoryPoint,
  type MonthlyHistoryPoint,
} from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIME_ZONE = 'Europe/Brussels';
const TIMEOUT_MS = 9000;
const HISTORY_CACHE_TTL_MS = 3 * 60 * 1000;
const WEATHER_TEMP_CACHE_TTL_MS = 30 * 60 * 1000;

type StatEntry = {
  start: number;
  end: number;
  change?: number | null;
  max?: number | null;
  mean?: number | null;
  state?: number | null;
};

type StatMap = Record<string, StatEntry[]>;
type HaConfig = { latitude?: number; longitude?: number };
type OpenMeteoTempResponse = { hourly?: { time?: string[]; temperature_2m?: (number | null)[] } };

let historyCache: { fetchedAt: number; data: EnergyHistorySnapshot } | null = null;
let locationCache: { lat: number; lon: number } | null = null;
let outdoorTempCache: { fetchedAt: number; byHourKey: Map<string, number>; byDate: Map<string, number> } | null = null;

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
  if (!res.ok) throw new Error(`Home Assistant antwoordde met ${res.status}`);
  return res.json() as Promise<T>;
}

async function haPost(path: string, body: unknown): Promise<void> {
  const cfg = haConfig()!;
  const res = await fetch(`${cfg.url}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Home Assistant antwoordde met ${res.status}`);
}

function brusselsParts(tsMs: number): { year: string; month: string; day: string; hour: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(tsMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') };
}

function hourKey(tsMs: number): string {
  const p = brusselsParts(tsMs);
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
}

function dayKey(tsMs: number): string {
  const p = brusselsParts(tsMs);
  return `${p.year}-${p.month}-${p.day}`;
}

function monthKey(tsMs: number): string {
  const p = brusselsParts(tsMs);
  return `${p.year}-${p.month}`;
}

function formatDayLabel(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', timeZone: TIME_ZONE });
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return dt.toLocaleDateString('nl-BE', { month: 'short', year: '2-digit', timeZone: TIME_ZONE });
}

function formatQuarterLabel(tsMs: number): string {
  const dt = new Date(tsMs);
  const day = dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TIME_ZONE });
  const time = dt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE });
  return `${day} ${time}`;
}

function toPos(n: number | null | undefined): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

function toFinite(n: number | null | undefined): number | null {
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function parseJsonMap(raw: string | undefined): Record<string, number> {
  if (!raw || !raw.trim().startsWith('{')) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = Number(v);
      if (/^\d{4}-\d{2}$/.test(k) && Number.isFinite(n) && n >= 0) {
        out[k] = n;
      }
    }
    return out;
  } catch {
    return {};
  }
}

async function getOutdoorTemps(now: Date): Promise<{ byHourKey: Map<string, number>; byDate: Map<string, number> }> {
  if (outdoorTempCache && now.getTime() - outdoorTempCache.fetchedAt < WEATHER_TEMP_CACHE_TTL_MS) {
    return { byHourKey: outdoorTempCache.byHourKey, byDate: outdoorTempCache.byDate };
  }

  if (!locationCache) {
    const cfg = await haGet<HaConfig>('/api/config');
    if (typeof cfg.latitude === 'number' && typeof cfg.longitude === 'number') {
      locationCache = { lat: cfg.latitude, lon: cfg.longitude };
    }
  }
  if (!locationCache) {
    return { byHourKey: new Map(), byDate: new Map() };
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${locationCache.lat}&longitude=${locationCache.lon}` +
    `&hourly=temperature_2m&past_days=7&forecast_days=1&timezone=${encodeURIComponent(TIME_ZONE)}`;
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return { byHourKey: new Map(), byDate: new Map() };

  const body = (await res.json()) as OpenMeteoTempResponse;
  const times = body.hourly?.time ?? [];
  const temps = body.hourly?.temperature_2m ?? [];

  const byHourKey = new Map<string, number>();
  const dayBuckets = new Map<string, number[]>();

  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const v = temps[i];
    if (!t || typeof v !== 'number' || !Number.isFinite(v)) continue;
    const hk = t.slice(0, 13);
    const dk = t.slice(0, 10);
    byHourKey.set(hk, v);
    const arr = dayBuckets.get(dk) ?? [];
    arr.push(v);
    dayBuckets.set(dk, arr);
  }

  const byDate = new Map<string, number>();
  for (const [dk, arr] of dayBuckets.entries()) {
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    byDate.set(dk, Math.round(avg * 10) / 10);
  }

  outdoorTempCache = { fetchedAt: now.getTime(), byHourKey, byDate };
  return { byHourKey, byDate };
}

async function queryHaStats(
  queries: { id: number; startTime: string; period: '5minute' | 'hour' | 'day' | 'month'; statisticIds: string[]; types: string[] }[],
): Promise<Map<number, StatMap>> {
  const cfg = haConfig()!;
  const wsUrl = cfg.url.replace(/^http/i, 'ws') + '/api/websocket';

  return new Promise((resolve, reject) => {
    const results = new Map<number, StatMap>();
    let settled = false;
    const ws = new WebSocket(wsUrl);

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // ignore
        }
        reject(new Error('Home Assistant WebSocket time-out'));
      }
    }, TIMEOUT_MS);

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(results);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          id?: number;
          success?: boolean;
          result?: StatMap;
        };
        if (msg.type === 'auth_required') {
          ws.send(JSON.stringify({ type: 'auth', access_token: cfg.token }));
        } else if (msg.type === 'auth_invalid') {
          finish(new Error('Home Assistant WebSocket authenticatie geweigerd'));
        } else if (msg.type === 'auth_ok') {
          for (const q of queries) {
            ws.send(
              JSON.stringify({
                id: q.id,
                type: 'recorder/statistics_during_period',
                start_time: q.startTime,
                period: q.period,
                statistic_ids: q.statisticIds,
                types: q.types,
              }),
            );
          }
        } else if (typeof msg.id === 'number') {
          results.set(msg.id, msg.success && msg.result ? msg.result : {});
          if (results.size >= queries.length) finish();
        }
      } catch (e) {
        finish(e instanceof Error ? e : new Error('Ongeldig WebSocket-antwoord'));
      }
    };

    ws.onerror = () => finish(new Error('Home Assistant WebSocket verbindingsfout'));
  });
}

export async function GET() {
  if (!haConfig()) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  const now = new Date();
  if (historyCache && now.getTime() - historyCache.fetchedAt < HISTORY_CACHE_TTL_MS) {
    return NextResponse.json(historyCache.data);
  }

  try {
    const start24h = new Date(now.getTime() - 24 * 3600_000).toISOString();
    const start7d = new Date(now.getTime() - 7 * 24 * 3600_000).toISOString();
    const start12m = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1)).toISOString();

    const [statsById, outdoorTemps, currentPeakState, archivedPeaksState, archivedEvState] = await Promise.all([
      queryHaStats([
        {
          id: 1,
          startTime: start24h,
          period: 'hour',
          statisticIds: [
            ENERGY_ENTITIES.gridImport,
            ENERGY_ENTITIES.gridExport,
            ENERGY_ENTITIES.gas,
            ENERGY_ENTITIES.pvTotalYieldKWh,
            ENERGY_ENTITIES.batterySoc,
            ENERGY_ENTITIES.indoorTempC,
            ENERGY_ENTITIES.gridPower,
          ],
          types: ['change', 'mean', 'max'],
        },
        {
          id: 2,
          startTime: start7d,
          period: 'day',
          statisticIds: [
            ENERGY_ENTITIES.gridImport,
            ENERGY_ENTITIES.gridExport,
            ENERGY_ENTITIES.gas,
            ENERGY_ENTITIES.pvTotalYieldKWh,
          ],
          types: ['change'],
        },
        {
          id: 3,
          startTime: start12m,
          period: 'month',
          statisticIds: [
            ENERGY_ENTITIES.gridImport,
            ENERGY_ENTITIES.gridExport,
            ENERGY_ENTITIES.gas,
            ENERGY_ENTITIES.pvTotalYieldKWh,
          ],
          types: ['change'],
        },
        {
          id: 4,
          startTime: start7d,
          period: '5minute',
          statisticIds: [ENERGY_ENTITIES.gridPower],
          types: ['mean'],
        },
        {
          id: 5,
          startTime: start7d,
          period: 'hour',
          statisticIds: [ENERGY_ENTITIES.gridPower],
          types: ['mean'],
        },
      ]),
      getOutdoorTemps(now).catch(() => ({ byHourKey: new Map<string, number>(), byDate: new Map<string, number>() })),
      haGet<{ state?: string }>(`/api/states/${ENERGY_ENTITIES.gridPeakMonth}`).catch(() => ({ state: undefined })),
      haGet<{ state?: string }>(`/api/states/${ENERGY_ENTITIES.archivedMonthlyPeaks}`).catch(() => ({ state: undefined })),
      haGet<{ state?: string }>(`/api/states/${ENERGY_ENTITIES.archivedEvMonthlyKWh}`).catch(() => ({ state: undefined })),
    ]);

    const currentPeakW = Number(currentPeakState.state);
    const currentMonthKey = monthKey(now.getTime());
    const archivedPeaks = parseJsonMap(archivedPeaksState.state);
    const archivedEvKWh = parseJsonMap(archivedEvState.state);

    // === Exacte 15-minuten kwartierpieken (laatste 7 dagen) ===
    const fiveMinPower = (statsById.get(4) ?? {})[ENERGY_ENTITIES.gridPower] ?? [];
    const { topPeaks: topPeaks7d, dailyPeakByDate } = computeQuarterPeaksFromFiveMin(
      fiveMinPower,
      formatQuarterLabel,
      dayKey,
      5,
    );

    // === Sluimerverbruik (nachtbasislast 01:00–05:00 over 7 dagen) ===
    const hourlyPower7d = (statsById.get(5) ?? {})[ENERGY_ENTITIES.gridPower] ?? [];
    const nightMeans: number[] = [];
    for (const r of hourlyPower7d) {
      if (typeof r.mean !== 'number' || !Number.isFinite(r.mean)) continue;
      const h = Number(brusselsParts(r.start).hour);
      if (h >= 1 && h <= 4) {
        nightMeans.push(r.mean);
      }
    }
    const baseload = computeBaseloadSummary(nightMeans);

    // === 1. Laatste 24 uur ===
    const hMap = statsById.get(1) ?? {};
    const hourBuckets = new Map<
      string,
      { tsMs: number; importKWh: number; exportKWh: number; pvKWh: number; gasM3: number; soc: number | null; indoor: number | null; peakW: number | null }
    >();
    const ensureHour = (startMs: number) => {
      const k = hourKey(startMs);
      let b = hourBuckets.get(k);
      if (!b) {
        b = { tsMs: startMs, importKWh: 0, exportKWh: 0, pvKWh: 0, gasM3: 0, soc: null, indoor: null, peakW: null };
        hourBuckets.set(k, b);
      }
      return b;
    };

    for (const r of hMap[ENERGY_ENTITIES.gridImport] ?? []) ensureHour(r.start).importKWh = toPos(r.change);
    for (const r of hMap[ENERGY_ENTITIES.gridExport] ?? []) ensureHour(r.start).exportKWh = toPos(r.change);
    for (const r of hMap[ENERGY_ENTITIES.gas] ?? []) ensureHour(r.start).gasM3 = toPos(r.change);
    for (const r of hMap[ENERGY_ENTITIES.pvTotalYieldKWh] ?? []) ensureHour(r.start).pvKWh = toPos(r.change);
    for (const r of hMap[ENERGY_ENTITIES.batterySoc] ?? []) ensureHour(r.start).soc = toFinite(r.mean);
    for (const r of hMap[ENERGY_ENTITIES.indoorTempC] ?? []) ensureHour(r.start).indoor = toFinite(r.mean);
    for (const r of hMap[ENERGY_ENTITIES.gridPower] ?? []) {
      const p = toFinite(r.max);
      if (p !== null) ensureHour(r.start).peakW = Math.max(0, p);
    }

    const hourly24h: HourlyHistoryPoint[] = [...hourBuckets.entries()]
      .sort((a, b) => a[1].tsMs - b[1].tsMs)
      .slice(-24)
      .map(([k, b]) => ({
        ts: new Date(b.tsMs).toISOString(),
        label: `${k.slice(11, 13)}u`,
        importKWh: Math.round(b.importKWh * 100) / 100,
        exportKWh: Math.round(b.exportKWh * 100) / 100,
        pvKWh: Math.round(b.pvKWh * 100) / 100,
        gasM3: Math.round(b.gasM3 * 1000) / 1000,
        batterySocMean: b.soc !== null ? Math.round(b.soc * 10) / 10 : null,
        outdoorTempC: outdoorTemps.byHourKey.get(k) ?? null,
        indoorTempC: b.indoor !== null ? Math.round(b.indoor * 10) / 10 : null,
        peakW: b.peakW !== null ? Math.round(b.peakW) : null,
      }));

    // === 2. Laatste 7 dagen ===
    const dMap = statsById.get(2) ?? {};
    const dayBuckets = new Map<string, { importKWh: number; exportKWh: number; pvKWh: number; gasM3: number }>();
    const ensureDay = (startMs: number) => {
      const k = dayKey(startMs + 6 * 3600_000);
      let b = dayBuckets.get(k);
      if (!b) {
        b = { importKWh: 0, exportKWh: 0, pvKWh: 0, gasM3: 0 };
        dayBuckets.set(k, b);
      }
      return b;
    };

    for (const r of dMap[ENERGY_ENTITIES.gridImport] ?? []) ensureDay(r.start).importKWh = toPos(r.change);
    for (const r of dMap[ENERGY_ENTITIES.gridExport] ?? []) ensureDay(r.start).exportKWh = toPos(r.change);
    for (const r of dMap[ENERGY_ENTITIES.gas] ?? []) ensureDay(r.start).gasM3 = toPos(r.change);
    for (const r of dMap[ENERGY_ENTITIES.pvTotalYieldKWh] ?? []) ensureDay(r.start).pvKWh = toPos(r.change);

    const daily7d: DailyHistoryPoint[] = [...dayBuckets.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([date, b]) => {
        const electricityEur =
          b.importKWh * ENERGY_TARIFFS.importPerKWh - b.exportKWh * ENERGY_TARIFFS.exportPerKWh;
        const gasEur = b.gasM3 * ENERGY_TARIFFS.gasPerM3;
        return {
          date,
          label: formatDayLabel(date),
          importKWh: Math.round(b.importKWh * 100) / 100,
          exportKWh: Math.round(b.exportKWh * 100) / 100,
          pvKWh: Math.round(b.pvKWh * 100) / 100,
          gasM3: Math.round(b.gasM3 * 100) / 100,
          peakW: dailyPeakByDate.get(date) ?? null,
          avgOutdoorTempC: outdoorTemps.byDate.get(date) ?? null,
          electricityEur: Math.round(electricityEur * 100) / 100,
          gasEur: Math.round(gasEur * 100) / 100,
        };
      });

    // === 3. Maandoverzicht (tot 12 maanden, incl. gearchiveerde/ingevulde maandpieken) ===
    const mMap = statsById.get(3) ?? {};
    const monthBuckets = new Map<
      string,
      { importKWh: number; exportKWh: number; pvKWh: number | null; gasM3: number; peakW: number | null }
    >();
    const ensureMonth = (startMs: number) => {
      const k = monthKey(startMs + 48 * 3600_000);
      let b = monthBuckets.get(k);
      if (!b) {
        b = { importKWh: 0, exportKWh: 0, pvKWh: null, gasM3: 0, peakW: null };
        monthBuckets.set(k, b);
      }
      return b;
    };

    for (const r of mMap[ENERGY_ENTITIES.gridImport] ?? []) ensureMonth(r.start).importKWh = toPos(r.change);
    for (const r of mMap[ENERGY_ENTITIES.gridExport] ?? []) ensureMonth(r.start).exportKWh = toPos(r.change);
    for (const r of mMap[ENERGY_ENTITIES.gas] ?? []) ensureMonth(r.start).gasM3 = toPos(r.change);
    for (const r of mMap[ENERGY_ENTITIES.pvTotalYieldKWh] ?? []) ensureMonth(r.start).pvKWh = toPos(r.change);

    for (const [mk, b] of monthBuckets.entries()) {
      const archived = archivedPeaks[mk];
      if (typeof archived === 'number' && archived > 0) {
        b.peakW = Math.round(archived);
      }
    }

    if (Number.isFinite(currentPeakW) && currentPeakW > 0) {
      const cur = monthBuckets.get(currentMonthKey);
      if (cur) cur.peakW = cur.peakW !== null ? Math.max(cur.peakW, Math.round(currentPeakW)) : Math.round(currentPeakW);
    }

    const capPerKwMonth = ENERGY_TARIFFS.capacityPerKwYear / 12;
    const monthly: MonthlyHistoryPoint[] = [...monthBuckets.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([mk, b]) => {
        const billedPeakW = Math.max(MIN_CAPACITY_PEAK_W, b.peakW ?? MIN_CAPACITY_PEAK_W);
        const electricityEur =
          b.importKWh * ENERGY_TARIFFS.importPerKWh - b.exportKWh * ENERGY_TARIFFS.exportPerKWh;
        const gasEur = b.gasM3 * ENERGY_TARIFFS.gasPerM3;
        const capacityEur = (billedPeakW / 1000) * capPerKwMonth;
        return {
          monthKey: mk,
          label: formatMonthLabel(mk),
          importKWh: Math.round(b.importKWh * 10) / 10,
          exportKWh: Math.round(b.exportKWh * 10) / 10,
          pvKWh: b.pvKWh !== null ? Math.round(b.pvKWh * 10) / 10 : null,
          gasM3: Math.round(b.gasM3 * 10) / 10,
          peakW: b.peakW,
          billedPeakW,
          electricityEur: Math.round(electricityEur * 100) / 100,
          gasEur: Math.round(gasEur * 100) / 100,
          capacityEur: Math.round(capacityEur * 100) / 100,
        };
      });

    const monthsWithPeaks = monthly.filter((m) => m.peakW !== null);
    const rollingPeakAvgW =
      monthsWithPeaks.length > 0
        ? Math.round(monthsWithPeaks.reduce((sum, m) => sum + m.billedPeakW, 0) / monthsWithPeaks.length)
        : null;

    // === 4. ID.7 maandoverzicht thuisladen (CREG-check) ===
    const evMonthly: EvMonthlySummary[] = Object.entries(archivedEvKWh)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 12)
      .map(([mk, kwh]) => {
        const [y, m] = mk.split('-').map(Number);
        const creg = getOfficialCregTariff(new Date(y, m - 1, 15));
        const actualCostEur = Math.round(kwh * ENERGY_TARIFFS.importPerKWh * 100) / 100;
        const reimbursedEur = Math.round(kwh * creg.rateEurPerKWh * 100) / 100;
        const marginEur = Math.round((reimbursedEur - actualCostEur) * 100) / 100;
        return {
          monthKey: mk,
          label: formatMonthLabel(mk),
          kwh: Math.round(kwh * 10) / 10,
          cregRateEur: creg.rateEurPerKWh,
          cregQuarterLabel: creg.quarterLabel,
          actualCostEur,
          reimbursedEur,
          marginEur,
        };
      });

    const payload: EnergyHistorySnapshot = {
      generatedAt: now.toISOString(),
      hourly24h,
      daily7d,
      monthly,
      rollingPeakAvgW,
      rollingPeakMonths: monthsWithPeaks.length,
      topPeaks7d,
      baseload,
      evMonthly,
    };

    historyCache = { fetchedAt: now.getTime(), data: payload };
    return NextResponse.json(payload);
  } catch (error) {
    console.error('Energie-historiek ophalen mislukt', error);
    return NextResponse.json({ error: 'Historiek niet beschikbaar' }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!haConfig()) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  let body: { type?: string; monthKey?: string; peakW?: number; kwh?: number };
  try {
    body = (await request.json()) as { type?: string; monthKey?: string; peakW?: number; kwh?: number };
  } catch {
    return NextResponse.json({ error: 'Ongeldige aanvraag' }, { status: 400 });
  }

  if (!body.monthKey || !/^\d{4}-\d{2}$/.test(body.monthKey)) {
    return NextResponse.json({ error: 'Ongeldige maand (verwacht YYYY-MM)' }, { status: 400 });
  }

  try {
    if (body.type === 'monthlyPeak') {
      const peakW = Number(body.peakW);
      if (!Number.isFinite(peakW) || peakW < 0 || peakW > 25000) {
        return NextResponse.json({ error: 'Maandpiek moet tussen 0 en 25.000 W liggen' }, { status: 400 });
      }
      const currentState = await haGet<{ state?: string }>(`/api/states/${ENERGY_ENTITIES.archivedMonthlyPeaks}`).catch(
        () => ({ state: undefined }),
      );
      const map = parseJsonMap(currentState.state);
      if (peakW === 0) delete map[body.monthKey];
      else map[body.monthKey] = Math.round(peakW);

      const trimmed = Object.fromEntries(
        Object.entries(map)
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-12),
      );
      await haPost('/api/services/input_text/set_value', {
        entity_id: ENERGY_ENTITIES.archivedMonthlyPeaks,
        value: JSON.stringify(trimmed),
      });
      historyCache = null;
      return NextResponse.json({ ok: true, peaks: trimmed });
    }

    if (body.type === 'evMonthKWh') {
      const kwh = Number(body.kwh);
      if (!Number.isFinite(kwh) || kwh < 0 || kwh > 5000) {
        return NextResponse.json({ error: 'kWh moet tussen 0 en 5.000 liggen' }, { status: 400 });
      }
      const currentState = await haGet<{ state?: string }>(`/api/states/${ENERGY_ENTITIES.archivedEvMonthlyKWh}`).catch(
        () => ({ state: undefined }),
      );
      const map = parseJsonMap(currentState.state);
      map[body.monthKey] = Math.round(kwh * 10) / 10;

      const trimmed = Object.fromEntries(
        Object.entries(map)
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-12),
      );
      await haPost('/api/services/input_text/set_value', {
        entity_id: ENERGY_ENTITIES.archivedEvMonthlyKWh,
        value: JSON.stringify(trimmed),
      });
      historyCache = null;
      return NextResponse.json({ ok: true, evMonthly: trimmed });
    }

    return NextResponse.json({ error: 'Onbekend type' }, { status: 400 });
  } catch (error) {
    console.error('Maandarchief bijwerken mislukt', error);
    return NextResponse.json({ error: 'Opslaan in Home Assistant mislukt' }, { status: 502 });
  }
}
