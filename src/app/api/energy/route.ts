import { NextResponse } from 'next/server';
import {
  buildSolarForecast,
  computePendingBatteryAction,
  DAILY_COUNTERS,
  ENERGY_AUTOMATIONS,
  ENERGY_ENTITIES,
  integrateEvChargingKWh,
  parseHomeWizardPeakTimestamp,
  RELOCK_BELOW_W,
  resolveCarChargingState,
  SOLAR_CONFIG,
  UNLOCK_ABOVE_W,
  type AutomationStatus,
  type BatteryPendingAction,
  type CarSnapshot,
  type EnergyEntityKey,
  type EnergySnapshot,
  type SolarForecast,
} from '@/lib/energy/shared';

export const dynamic = 'force-dynamic';

const TIME_ZONE = 'Europe/Brussels';
const TIMEOUT_MS = 8000;
// Zoekvenster na middernacht om een geldige beginstand te vinden (bv. als een sensor net 'unavailable' was).
const DAY_START_WINDOW_MS = 60 * 60 * 1000;
const SOLAR_CACHE_TTL_MS = 30 * 60 * 1000;
const PEAK_TS_CACHE_TTL_MS = 5 * 60 * 1000;
const BATTERY_GRACE_MS = 5 * 60 * 1000;
const BATTERY_HISTORY_FALLBACK_TTL_MS = 8 * 1000;
const EV_TODAY_CACHE_TTL_MS = 60 * 1000;
const DEFAULT_P1_URL = 'http://192.168.1.59';

type HaState = {
  entity_id: string;
  state: string;
  last_changed?: string;
  lu?: number;
  attributes?: { last_triggered?: string | null; temperature?: number | null };
};
type HaConfig = { latitude?: number; longitude?: number };
type OpenMeteoResponse = { hourly?: { time?: string[]; global_tilted_irradiance?: (number | null)[] } };
type P1DataResponse = { montly_power_peak_timestamp?: number | string | null };
type DailyKey = (typeof DAILY_COUNTERS)[number];

let dayStartCache: { day: string; values: Record<DailyKey, number | null> } | null = null;
let locationCache: { lat: number; lon: number } | null = null;
let solarRawCache: { fetchedAt: number; times: string[]; gti: (number | null)[] } | null = null;
let peakTsCache: { fetchedAt: number; peakW: number | null; peakAt: string | null } | null = null;
let lastBatteryCache: { seenAt: number; data: EnergySnapshot['battery'] } | null = null;
let batteryHistoryCache: { fetchedAt: number; data: Partial<EnergySnapshot['battery']> } | null = null;
let evTodayCache: { fetchedAt: number; day: string; kwh: number } | null = null;

function haConfig() {
  const url = process.env.HA_URL?.replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  return url && token ? { url, token } : null;
}

function solarSettings() {
  const kwp = Number(process.env.SOLAR_KWP) || SOLAR_CONFIG.kwp;
  const tilt = Number(process.env.SOLAR_TILT);
  const azimuth = Number(process.env.SOLAR_AZIMUTH);
  return {
    kwp,
    tiltDeg: Number.isFinite(tilt) && process.env.SOLAR_TILT ? tilt : SOLAR_CONFIG.tiltDeg,
    azimuthDeg: Number.isFinite(azimuth) && process.env.SOLAR_AZIMUTH ? azimuth : SOLAR_CONFIG.azimuthDeg,
  };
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

// Lokale datum/tijd in België + middernacht als UTC-tijdstip, onafhankelijk van de tijdzone van de server.
function brusselsClock(now: Date): {
  day: string;
  tomorrow: string;
  hour: number;
  minute: number;
  start: Date;
} {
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
  const [y, m, d, hour, minute, second] = [
    get('year'),
    get('month'),
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  ];
  const localAsUtc = Date.UTC(y, m - 1, d, hour, minute, second);
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  const fmt = (date: Date) =>
    `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1));
  return {
    day: fmt(todayUtc),
    tomorrow: fmt(tomorrowUtc),
    hour,
    minute,
    start: new Date(todayUtc.getTime() - offsetMs),
  };
}

async function dayStartValues(now: Date): Promise<Record<DailyKey, number | null>> {
  const { day, start } = brusselsClock(now);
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

async function getHaLocation(): Promise<{ lat: number; lon: number } | null> {
  if (locationCache) return locationCache;
  const cfg = await haGet<HaConfig>('/api/config');
  if (typeof cfg.latitude === 'number' && typeof cfg.longitude === 'number') {
    locationCache = { lat: cfg.latitude, lon: cfg.longitude };
    return locationCache;
  }
  return null;
}

async function getSolarForecast(now: Date): Promise<SolarForecast | null> {
  const clock = brusselsClock(now);
  const settings = solarSettings();

  if (!solarRawCache || now.getTime() - solarRawCache.fetchedAt > SOLAR_CACHE_TTL_MS) {
    const loc = await getHaLocation();
    if (!loc) return null;

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&hourly=global_tilted_irradiance&tilt=${settings.tiltDeg}&azimuth=${settings.azimuthDeg}` +
      `&forecast_days=2&timezone=${encodeURIComponent(TIME_ZONE)}`;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Open-Meteo antwoordde met ${res.status}`);
    const body = (await res.json()) as OpenMeteoResponse;
    const times = body.hourly?.time ?? [];
    const gti = body.hourly?.global_tilted_irradiance ?? [];
    if (times.length === 0) return null;
    solarRawCache = { fetchedAt: now.getTime(), times, gti };
  }

  return buildSolarForecast(
    solarRawCache.times,
    solarRawCache.gti,
    clock.day,
    clock.tomorrow,
    clock.hour,
    clock.minute,
    settings.kwp,
  );
}

function diff(current: number | null, start: number | null): number | null {
  if (current === null || start === null) return null;
  return Math.max(0, current - start);
}

async function getPeakMonthTimestamp(now: Date, peakMonthW: number | null): Promise<string | null> {
  if (
    peakTsCache &&
    peakTsCache.peakW === peakMonthW &&
    now.getTime() - peakTsCache.fetchedAt < PEAK_TS_CACHE_TTL_MS
  ) {
    return peakTsCache.peakAt;
  }

  const p1Url = (process.env.P1_METER_URL || DEFAULT_P1_URL).replace(/\/+$/, '');
  const res = await fetch(`${p1Url}/api/v1/data`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) return peakTsCache?.peakAt ?? null;
  const body = (await res.json()) as P1DataResponse;
  const peakAt = parseHomeWizardPeakTimestamp(body.montly_power_peak_timestamp);
  peakTsCache = { fetchedAt: now.getTime(), peakW: peakMonthW, peakAt };
  return peakAt;
}

async function getPendingBatteryAction(
  now: Date,
  kind: 'relock' | 'unlock',
): Promise<BatteryPendingAction | null> {
  const start = new Date(now.getTime() - 2 * 60 * 1000);
  const history = await haGet<HaState[][]>(
    `/api/history/period/${encodeURIComponent(start.toISOString())}` +
      `?filter_entity_id=${ENERGY_ENTITIES.gridPower}&minimal_response&no_attributes`,
  );
  const series = history[0];
  if (!series || series.length === 0) return null;
  return computePendingBatteryAction(series, kind, now.getTime());
}

/**
 * Valt bij kortstondige Modbus-unavailable terug op de laatst geldige waarden uit de afgelopen 30 min HA-historiek.
 */
async function getBatteryHistoryFallback(now: Date): Promise<Partial<EnergySnapshot['battery']>> {
  if (batteryHistoryCache && now.getTime() - batteryHistoryCache.fetchedAt < BATTERY_HISTORY_FALLBACK_TTL_MS) {
    return batteryHistoryCache.data;
  }

  const numericKeys = [
    'batterySoc',
    'batteryNetPower',
    'batteryRemainingKWh',
    'batteryCapacityKWh',
    'batteryChargedDaily',
    'batteryDischargedDaily',
    'batteryTotalChargedKWh',
    'batteryTotalDischargedKWh',
    'batteryMaxDischargePower',
    'batteryEfficiency',
  ] as const;
  const stateKeys = ['batteryModbusControl', 'batteryForceMode', 'batteryMode'] as const;

  const start = new Date(now.getTime() - 30 * 60 * 1000);
  const ids = [...numericKeys, ...stateKeys].map((k) => ENERGY_ENTITIES[k]).join(',');
  const history = await haGet<HaState[][]>(
    `/api/history/period/${encodeURIComponent(start.toISOString())}` +
      `?filter_entity_id=${ids}&minimal_response&no_attributes`,
  );

  const lastValidNumById = new Map<string, number>();
  const lastValidStrById = new Map<string, string>();
  for (const series of history) {
    const id = series[0]?.entity_id;
    if (!id) continue;
    for (let i = series.length - 1; i >= 0; i--) {
      const st = series[i].state;
      if (st && st !== 'unavailable' && st !== 'unknown') {
        if (!lastValidStrById.has(id)) lastValidStrById.set(id, st);
        const n = toNumber(st);
        if (n !== null && !lastValidNumById.has(id)) lastValidNumById.set(id, n);
        if (lastValidNumById.has(id) && lastValidStrById.has(id)) break;
      }
    }
  }

  const histCtrlOn = lastValidStrById.get(ENERGY_ENTITIES.batteryModbusControl) === 'on';
  const histForce = lastValidStrById.get(ENERGY_ENTITIES.batteryForceMode) ?? null;
  const histModeRaw = lastValidStrById.get(ENERGY_ENTITIES.batteryMode) ?? null;
  const histModeLabel =
    histCtrlOn && histForce === 'charge'
      ? 'Buffer laden'
      : histModeRaw === 'anti_feed'
        ? 'Auto'
        : histModeRaw;

  const data: Partial<EnergySnapshot['battery']> = {
    socPercent: lastValidNumById.get(ENERGY_ENTITIES.batterySoc) ?? null,
    powerW: lastValidNumById.get(ENERGY_ENTITIES.batteryNetPower) ?? null,
    remainingKWh: lastValidNumById.get(ENERGY_ENTITIES.batteryRemainingKWh) ?? null,
    capacityKWh: lastValidNumById.get(ENERGY_ENTITIES.batteryCapacityKWh) ?? null,
    chargedTodayKWh: lastValidNumById.get(ENERGY_ENTITIES.batteryChargedDaily) ?? null,
    dischargedTodayKWh: lastValidNumById.get(ENERGY_ENTITIES.batteryDischargedDaily) ?? null,
    totalChargedKWh: lastValidNumById.get(ENERGY_ENTITIES.batteryTotalChargedKWh) ?? null,
    totalDischargedKWh: lastValidNumById.get(ENERGY_ENTITIES.batteryTotalDischargedKWh) ?? null,
    maxDischargeW: lastValidNumById.get(ENERGY_ENTITIES.batteryMaxDischargePower) ?? null,
    efficiencyPercent: lastValidNumById.get(ENERGY_ENTITIES.batteryEfficiency) ?? null,
    operatingMode: histModeLabel,
    bufferChargingActive: histCtrlOn && histForce === 'charge',
  };
  batteryHistoryCache = { fetchedAt: now.getTime(), data };
  return data;
}

async function getEvChargedTodayKWh(now: Date): Promise<number> {
  const clock = brusselsClock(now);
  if (evTodayCache && evTodayCache.day === clock.day && now.getTime() - evTodayCache.fetchedAt < EV_TODAY_CACHE_TTL_MS) {
    return evTodayCache.kwh;
  }

  const ids = `${ENERGY_ENTITIES.carChargingHome},${ENERGY_ENTITIES.carChargePowerKw}`;
  const history = await haGet<HaState[][]>(
    `/api/history/period/${encodeURIComponent(clock.start.toISOString())}` +
      `?filter_entity_id=${ids}&minimal_response&no_attributes`,
  );

  const homeSeries = history.find((s) => s[0]?.entity_id === ENERGY_ENTITIES.carChargingHome) ?? [];
  const powerSeries = history.find((s) => s[0]?.entity_id === ENERGY_ENTITIES.carChargePowerKw) ?? [];
  const kwh = integrateEvChargingKWh(homeSeries, powerSeries, clock.start.getTime(), now.getTime());
  evTodayCache = { fetchedAt: now.getTime(), day: clock.day, kwh };
  return kwh;
}

export async function GET() {
  if (!haConfig()) {
    return NextResponse.json({ error: 'HA_URL en/of HA_TOKEN zijn niet ingesteld' }, { status: 503 });
  }

  try {
    const now = new Date();
    const [states, start, solar] = await Promise.all([
      haGet<HaState[]>('/api/states'),
      dayStartValues(now).catch((error) => {
        console.error('Home Assistant history ophalen mislukt', error);
        return null;
      }),
      getSolarForecast(now).catch((error) => {
        console.error('Zonnevoorspelling ophalen mislukt', error);
        return null;
      }),
    ]);

    const stateById = new Map(states.map((s) => [s.entity_id, s.state]));
    const fullStateById = new Map(states.map((s) => [s.entity_id, s]));
    const rawState = (key: EnergyEntityKey) => {
      const s = stateById.get(ENERGY_ENTITIES[key]);
      return s && s !== 'unknown' && s !== 'unavailable' ? s : null;
    };
    const value = (key: EnergyEntityKey) => toNumber(stateById.get(ENERGY_ENTITIES[key]));
    const today = (key: DailyKey) => diff(value(key), start?.[key] ?? null);

    const automations: AutomationStatus[] = ENERGY_AUTOMATIONS.map((def) => {
      const st = fullStateById.get(def.entityId);
      return {
        key: def.key,
        enabled: st ? st.state === 'on' : null,
        lastTriggered: st?.attributes?.last_triggered ?? null,
      };
    });

    const whToKWh = (wh: number | null) => (wh === null ? null : wh / 1000);

    // SMA Sunny Boy 1.5 levert daily_yield in Wh; bij slaapstand vallen we terug op total_yield vs middernacht.
    const pvDailyKWh = whToKWh(value('pvDailyYieldWh')) ?? today('pvTotalYieldKWh');
    const modbusControlOn = stateById.get(ENERGY_ENTITIES.batteryModbusControl) === 'on';
    const forceMode = rawState('batteryForceMode');
    const modeLabel =
      modbusControlOn && forceMode === 'charge'
        ? 'Buffer laden'
        : rawState('batteryMode') === 'anti_feed'
          ? 'Auto'
          : rawState('batteryMode');

    const peakMonthW = value('gridPeakMonth');
    const peakMonthAt = await getPeakMonthTimestamp(now, peakMonthW).catch(() => peakTsCache?.peakAt ?? null);

    const rawBattery: EnergySnapshot['battery'] = {
      socPercent: value('batterySoc'),
      powerW: value('batteryNetPower'),
      remainingKWh: value('batteryRemainingKWh'),
      capacityKWh: value('batteryCapacityKWh'),
      chargedTodayKWh: value('batteryChargedDaily'),
      dischargedTodayKWh: value('batteryDischargedDaily'),
      totalChargedKWh: value('batteryTotalChargedKWh'),
      totalDischargedKWh: value('batteryTotalDischargedKWh'),
      maxDischargeW: value('batteryMaxDischargePower'),
      operatingMode: modeLabel,
      efficiencyPercent: value('batteryEfficiency'),
      bufferChargingActive: modbusControlOn && forceMode === 'charge',
      pendingAction: null,
    };

    // Korte grace-buffer (5 min) + 30 min HA-historiek fallback zodat korte Modbus-hikken het scherm niet blanco maken.
    const graceValid = lastBatteryCache !== null && now.getTime() - lastBatteryCache.seenAt < BATTERY_GRACE_MS;
    const prev = graceValid ? lastBatteryCache!.data : null;
    const histFallback =
      rawBattery.socPercent === null && prev === null
        ? await getBatteryHistoryFallback(now).catch(() => ({} as Partial<EnergySnapshot['battery']>))
        : {};
    const battery: EnergySnapshot['battery'] = {
      socPercent: rawBattery.socPercent ?? prev?.socPercent ?? histFallback.socPercent ?? null,
      powerW: rawBattery.powerW ?? prev?.powerW ?? histFallback.powerW ?? null,
      remainingKWh: rawBattery.remainingKWh ?? prev?.remainingKWh ?? histFallback.remainingKWh ?? null,
      capacityKWh: rawBattery.capacityKWh ?? prev?.capacityKWh ?? histFallback.capacityKWh ?? null,
      chargedTodayKWh: rawBattery.chargedTodayKWh ?? prev?.chargedTodayKWh ?? histFallback.chargedTodayKWh ?? null,
      dischargedTodayKWh:
        rawBattery.dischargedTodayKWh ?? prev?.dischargedTodayKWh ?? histFallback.dischargedTodayKWh ?? null,
      totalChargedKWh: rawBattery.totalChargedKWh ?? prev?.totalChargedKWh ?? histFallback.totalChargedKWh ?? null,
      totalDischargedKWh:
        rawBattery.totalDischargedKWh ?? prev?.totalDischargedKWh ?? histFallback.totalDischargedKWh ?? null,
      maxDischargeW: rawBattery.maxDischargeW ?? prev?.maxDischargeW ?? histFallback.maxDischargeW ?? null,
      operatingMode: rawBattery.operatingMode ?? prev?.operatingMode ?? histFallback.operatingMode ?? null,
      efficiencyPercent: rawBattery.efficiencyPercent ?? prev?.efficiencyPercent ?? histFallback.efficiencyPercent ?? null,
      bufferChargingActive:
        rawBattery.socPercent !== null
          ? rawBattery.bufferChargingActive
          : (prev?.bufferChargingActive ?? histFallback.bufferChargingActive ?? false),
      pendingAction: null,
    };
    if (rawBattery.socPercent !== null && rawBattery.powerW !== null) {
      lastBatteryCache = { seenAt: now.getTime(), data: battery };
    }

    // Check of de 30s relock- of 20s unlock-timer van `energie_piek_ontgrendeling` nu loopt.
    const gridPowerW = value('gridPower');
    const carChargingHome = stateById.get(ENERGY_ENTITIES.carChargingHome) === 'on';
    const peakUnlockEnabled = automations.find((a) => a.key === 'peakUnlock')?.enabled === true;
    const monthNum = Number(brusselsClock(now).day.slice(5, 7));
    const isWinterOrCloudy =
      [11, 12, 1, 2].includes(monthNum) || (solar !== null && solar.todayTotalKWh < 3.5);

    let pendingKind: 'relock' | 'unlock' | null = null;
    if (
      peakUnlockEnabled &&
      !carChargingHome &&
      !battery.bufferChargingActive &&
      gridPowerW !== null &&
      battery.socPercent !== null
    ) {
      if (
        battery.maxDischargeW !== null &&
        battery.maxDischargeW > 0 &&
        gridPowerW < RELOCK_BELOW_W &&
        battery.socPercent < 42 &&
        isWinterOrCloudy
      ) {
        pendingKind = 'relock';
      } else if (battery.maxDischargeW === 0 && gridPowerW > UNLOCK_ABOVE_W && battery.socPercent > 14) {
        pendingKind = 'unlock';
      }
    }

    if (pendingKind) {
      const pendingAction = await getPendingBatteryAction(now, pendingKind).catch(() => null);
      battery.pendingAction = pendingAction;
    }

    // Volkswagen ID.7 Tourer Pro (VW Group EU Data Act).
    const carStatus = rawState('carIntegrationStatus');
    const carSoc = value('carBatterySoc');
    const carLockedRaw = rawState('carLocked');
    const carLastUpdated = rawState('carLastUpdated');
    const carMinutesAgo =
      carLastUpdated && !Number.isNaN(Date.parse(carLastUpdated))
        ? Math.max(0, Math.round((now.getTime() - Date.parse(carLastUpdated)) / 60000))
        : value('carMinutesSinceSnapshot');

    const carChargedTodayKWh = await getEvChargedTodayKWh(now).catch(() => null);
    const weatherTemp = fullStateById.get(ENERGY_ENTITIES.weatherHome)?.attributes?.temperature;
    const outdoorTempC =
      typeof weatherTemp === 'number' && Number.isFinite(weatherTemp) ? weatherTemp : value('carOutsideTempC');

    const rawCarCharging = stateById.get(ENERGY_ENTITIES.carCharging) === 'on';
    const carChargeType = rawState('carChargeType');
    const carCharging = resolveCarChargingState(rawCarCharging, carChargeType, carChargingHome, carMinutesAgo);

    const car: CarSnapshot | null =
      carStatus !== null || carSoc !== null
        ? {
            name: 'VW ID.7 Tourer Pro',
            socPercent: carSoc,
            rangeKm: value('carRangeKm'),
            energyKWh: value('carEnergyKWh'),
            capacityKWh: value('carCapacityKWh'),
            targetSocPercent: value('carTargetSoc'),
            charging: carCharging,
            chargePowerKw: carCharging ? value('carChargePowerKw') : 0,
            chargeState: rawCarCharging && !carCharging ? 'charge_state_ready_for_charging' : rawState('carChargeState'),
            chargeType: carChargeType,
            // In Home Assistant (device_class: lock) betekent 'off' vergrendeld en 'on' ontgrendeld.
            locked: carLockedRaw === null ? null : carLockedRaw === 'off',
            mileageKm: value('carMileageKm'),
            outsideTempC: value('carOutsideTempC'),
            lastUpdated: carLastUpdated,
            minutesAgo: carMinutesAgo,
            status: carStatus,
            chargedTodayKWh: carChargedTodayKWh,
          }
        : null;

    const snapshot: EnergySnapshot = {
      updatedAt: now.toISOString(),
      grid: {
        powerW: gridPowerW,
        averageDemandW: value('gridAverageDemand'),
        peakMonthW,
        peakMonthAt,
        tariff: value('gridTariff'),
        importTodayKWh: today('gridImport'),
        exportTodayKWh: today('gridExport'),
      },
      gas: { todayM3: today('gas') },
      climate: {
        indoorTempC: value('indoorTempC'),
        outdoorTempC,
      },
      battery,
      pv: {
        powerW: value('pvPower'),
        todayKWh: pvDailyKWh,
      },
      solar,
      carChargingHome,
      car,
      automations,
    };

    return NextResponse.json(snapshot);
  } catch (error) {
    console.error('Home Assistant ophalen mislukt', error);
    return NextResponse.json({ error: 'Home Assistant niet bereikbaar' }, { status: 502 });
  }
}
