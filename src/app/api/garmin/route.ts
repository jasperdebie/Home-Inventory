import { NextResponse } from 'next/server';
import {
  buildYearlyActivityStats,
  deriveAthleteName,
  YEARLY_ACTIVITY_GOAL,
  type GarminActivity,
  type GarminAthlete,
  type GarminDailyPoint,
  type GarminGoalEvent,
  type GarminSnapshot,
} from '@/lib/garmin/shared';
import { syncAndLoadYearlyActivities } from '@/lib/garmin/activities-store';

export const dynamic = 'force-dynamic';

const TIME_ZONE = 'Europe/Brussels';
const TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 60 * 1000;

type HaConfigEntry = {
  entry_id: string;
  domain: string;
  title: string;
  state: string;
  disabled_by?: string | null;
  created_at?: number;
};

type HaDeviceEntry = {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
  config_entries?: string[];
};

type HaEntityEntry = {
  entity_id: string;
  unique_id?: string | null;
  config_entry_id?: string | null;
  disabled_by?: string | null;
};

type HaState = {
  entity_id: string;
  state: string;
  last_updated?: string;
  attributes?: Record<string, unknown>;
};

type StatEntry = {
  start: number;
  end: number;
  max?: number | null;
  mean?: number | null;
  state?: number | null;
};

type StatMap = Record<string, StatEntry[]>;

let snapshotCache: { fetchedAt: number; data: GarminSnapshot } | null = null;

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
  if (!res.ok) throw new Error(`Home Assistant antwoordde met ${res.status} op ${path}`);
  return res.json() as Promise<T>;
}

function toNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'unknown' || trimmed === 'unavailable' || trimmed === 'none') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^(unknown|unavailable|none|null)$/i.test(trimmed)) return null;
  return trimmed;
}

function stateNumber(state: HaState | undefined): number | null {
  return state ? toNumber(state.state) : null;
}

function stateText(state: HaState | undefined): string | null {
  return state ? toText(state.state) : null;
}

function stateUnit(state: HaState | undefined): string {
  const u = state?.attributes?.unit_of_measurement;
  return typeof u === 'string' ? u.trim().toLowerCase() : '';
}

function toMeters(state: HaState | undefined): number | null {
  const val = stateNumber(state);
  if (val === null) return null;
  const unit = stateUnit(state);
  if (unit === 'km' || unit === 'kilometers' || unit === 'kilometres') return Math.round(val * 1000);
  if (unit === 'mi' || unit === 'miles') return Math.round(val * 1609.344);
  return Math.round(val);
}

function toMinutes(state: HaState | undefined): number | null {
  const val = stateNumber(state);
  if (val === null) return null;
  const unit = stateUnit(state);
  if (unit === 'h' || unit === 'hr' || unit === 'hrs' || unit === 'hour' || unit === 'hours') {
    return Math.round(val * 60);
  }
  if (unit === 's' || unit === 'sec' || unit === 'seconds') {
    return Math.round(val / 60);
  }
  return Math.round(val);
}

function brusselsDateIso(tsMs: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(tsMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function buildLastSevenDays(now: Date): { iso: string; label: string }[] {
  const todayIso = brusselsDateIso(now.getTime());
  const [y, m, d] = todayIso.split('-').map(Number);
  const out: { iso: string; label: string }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(Date.UTC(y, m - 1, d - offset, 12, 0, 0));
    const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    const label = dt.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', timeZone: TIME_ZONE });
    out.push({ iso, label });
  }
  return out;
}

function parseGoalEvent(state: HaState | undefined): GarminGoalEvent | null {
  if (!state) return null;
  const attrs = state.attributes ?? {};
  const name = toText(attrs.eventName) ?? stateText(state);
  if (!name) return null;

  const rawDist = toNumber(attrs.targetDistance);
  const rawUnit = toText(attrs.targetDistanceUnit)?.toLowerCase() ?? '';
  let targetDistanceKm: number | null = null;
  if (rawDist !== null && rawDist > 0) {
    const isKm = rawUnit.includes('km') || rawUnit.includes('kilo');
    const isMeters = !isKm && (rawUnit === 'm' || rawUnit.includes('meter') || rawDist > 500);
    const km = isMeters ? rawDist / 1000 : rawDist;
    const rounded = Math.round(km * 10) / 10;
    targetDistanceKm = rounded > 0 ? rounded : null;
  }

  return {
    name,
    date: toText(attrs.date),
    daysUntil: toNumber(attrs.days_until_event),
    targetDistanceKm,
    eventType: toText(attrs.eventType),
  };
}

function parseSingleActivity(state: HaState | undefined): GarminActivity | null {
  if (!state) return null;
  const rec = state.attributes;
  if (!rec || typeof rec !== 'object') return null;

  const startTime =
    toText(rec.startTime) ??
    toText(rec.startTimeLocal) ??
    toText(rec.startTimeGMT) ??
    '';
  const idVal = rec.activityId ?? rec.id;
  if (!startTime || idVal === undefined || idVal === null) return null;

  const rawType = rec.activityType;
  let type = 'sport';
  if (typeof rawType === 'string' && rawType.trim()) {
    type = rawType.trim();
  } else if (rawType && typeof rawType === 'object' && 'typeKey' in rawType) {
    const tk = (rawType as Record<string, unknown>).typeKey;
    if (typeof tk === 'string' && tk.trim()) type = tk.trim();
  }

  const name = toText(rec.activityName) ?? toText(rec.name) ?? stateText(state) ?? type;
  const distanceMeters = Math.max(0, toNumber(rec.distance) ?? 0);
  const durationSeconds = Math.max(0, toNumber(rec.duration) ?? 0);

  return {
    id: String(idVal),
    name,
    type,
    startTime,
    distanceMeters: Math.round(distanceMeters),
    durationSeconds: Math.round(durationSeconds),
    calories: toNumber(rec.calories),
    averageHr: toNumber(rec.averageHR ?? rec.averageHr),
    maxHr: toNumber(rec.maxHR ?? rec.maxHr),
    elevationGain: toNumber(rec.elevationGain),
    steps: toNumber(rec.steps),
  };
}

function mergeActivities(primary: GarminActivity[], extra: GarminActivity | null): GarminActivity[] {
  const byId = new Map<string, GarminActivity>();
  for (const act of primary) {
    byId.set(act.id, act);
  }
  if (extra) {
    const prev = byId.get(extra.id);
    byId.set(extra.id, {
      ...extra,
      calories: extra.calories ?? prev?.calories ?? null,
      averageHr: extra.averageHr ?? prev?.averageHr ?? null,
      maxHr: extra.maxHr ?? prev?.maxHr ?? null,
      elevationGain: extra.elevationGain ?? prev?.elevationGain ?? null,
      steps: extra.steps ?? prev?.steps ?? null,
    });
  }
  return Array.from(byId.values()).sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
}

function parseActivities(state: HaState | undefined): GarminActivity[] {
  if (!state) return [];
  const raw = state.attributes?.last_activities;
  if (!Array.isArray(raw)) return [];

  const parsed: GarminActivity[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const rawType = rec.activityType;
    let type = 'sport';
    if (typeof rawType === 'string' && rawType.trim()) {
      type = rawType.trim();
    } else if (rawType && typeof rawType === 'object' && 'typeKey' in rawType) {
      const tk = (rawType as Record<string, unknown>).typeKey;
      if (typeof tk === 'string' && tk.trim()) type = tk.trim();
    }

    const startTime =
      toText(rec.startTime) ??
      toText(rec.startTimeLocal) ??
      toText(rec.startTimeGMT) ??
      '';
    if (!startTime) continue;

    const idVal = rec.activityId ?? rec.id ?? `${startTime}-${i}`;
    const name = toText(rec.activityName) ?? toText(rec.name) ?? type;
    const distanceMeters = Math.max(0, toNumber(rec.distance) ?? 0);
    const durationSeconds = Math.max(0, toNumber(rec.duration) ?? 0);

    parsed.push({
      id: String(idVal),
      name,
      type,
      startTime,
      distanceMeters: Math.round(distanceMeters),
      durationSeconds: Math.round(durationSeconds),
      calories: toNumber(rec.calories),
      averageHr: toNumber(rec.averageHR ?? rec.averageHr),
      maxHr: toNumber(rec.maxHR ?? rec.maxHr),
      elevationGain: toNumber(rec.elevationGain),
      steps: toNumber(rec.steps),
    });
  }

  return parsed.sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
}

type WsGarminBundle = {
  entries: HaConfigEntry[];
  devices: HaDeviceEntry[];
  entities: HaEntityEntry[];
  stats: StatMap;
};

/**
 * Haalt via één enkele Home Assistant WebSocket-sessie alle Garmin Connect-accounts,
 * apparaten, entiteiten en 7-dagen dagstatistieken op.
 */
async function fetchHaGarminRegistryAndStats(startIso: string): Promise<WsGarminBundle> {
  const cfg = haConfig()!;
  const wsUrl = cfg.url.replace(/^http/i, 'ws') + '/api/websocket';

  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new WebSocket(wsUrl);

    let entries: HaConfigEntry[] | null = null;
    let devices: HaDeviceEntry[] | null = null;
    let entities: HaEntityEntry[] | null = null;
    let statsSent = false;
    let stats: StatMap = {};

    const timer = setTimeout(() => {
      finish(new Error('Home Assistant WebSocket time-out'));
    }, TIMEOUT_MS);

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // negeer
      }
      if (err) reject(err);
      else resolve({ entries: entries ?? [], devices: devices ?? [], entities: entities ?? [], stats });
    };

    const maybeQueryStatsOrFinish = () => {
      if (entries === null || devices === null || entities === null || statsSent) return;
      statsSent = true;

      const activeEntryIds = new Set(entries.filter((e) => !e.disabled_by).map((e) => e.entry_id));
      const statMetricSuffixes = new Set([
        'totalSteps',
        'sleepScore',
        'bodyBatteryHighestValue',
        'activeKilocalories',
      ]);

      const statIds: string[] = [];
      for (const ent of entities) {
        if (!ent.config_entry_id || !activeEntryIds.has(ent.config_entry_id) || ent.disabled_by) continue;
        const prefix = `${ent.config_entry_id}_`;
        if (!ent.unique_id || !ent.unique_id.startsWith(prefix)) continue;
        const suffix = ent.unique_id.slice(prefix.length);
        if (statMetricSuffixes.has(suffix)) {
          statIds.push(ent.entity_id);
        }
      }

      if (statIds.length === 0) {
        finish();
        return;
      }

      ws.send(
        JSON.stringify({
          id: 4,
          type: 'recorder/statistics_during_period',
          start_time: startIso,
          period: 'day',
          statistic_ids: statIds,
          types: ['max', 'state'],
        }),
      );
    };

    ws.onmessage = (event) => {
      let msg: { id?: number; type?: string; success?: boolean; result?: unknown; error?: { message?: string } };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'auth_required') {
        ws.send(JSON.stringify({ type: 'auth', access_token: cfg.token }));
        return;
      }
      if (msg.type === 'auth_invalid') {
        finish(new Error('Home Assistant authenticatie geweigerd'));
        return;
      }
      if (msg.type === 'auth_ok') {
        ws.send(JSON.stringify({ id: 1, type: 'config_entries/get', domain: 'garmin_connect' }));
        ws.send(JSON.stringify({ id: 2, type: 'config/device_registry/list' }));
        ws.send(JSON.stringify({ id: 3, type: 'config/entity_registry/list' }));
        return;
      }
      if (msg.type !== 'result') return;

      if (msg.id === 1) {
        if (!msg.success) {
          finish(new Error(msg.error?.message ?? 'Kon Garmin Connect-accounts niet ophalen'));
          return;
        }
        entries = Array.isArray(msg.result) ? (msg.result as HaConfigEntry[]) : [];
        maybeQueryStatsOrFinish();
      } else if (msg.id === 2) {
        devices = msg.success && Array.isArray(msg.result) ? (msg.result as HaDeviceEntry[]) : [];
        maybeQueryStatsOrFinish();
      } else if (msg.id === 3) {
        entities = msg.success && Array.isArray(msg.result) ? (msg.result as HaEntityEntry[]) : [];
        maybeQueryStatsOrFinish();
      } else if (msg.id === 4) {
        stats = msg.success && msg.result && typeof msg.result === 'object' ? (msg.result as StatMap) : {};
        finish();
      }
    };

    ws.onerror = () => finish(new Error('Home Assistant WebSocket-fout'));
  });
}

function statDayValue(stats: StatMap, entityId: string | undefined, dayIso: string): number | null {
  if (!entityId) return null;
  const list = stats[entityId];
  if (!list || list.length === 0) return null;
  let best: number | null = null;
  for (const row of list) {
    // Gebruik het midden van het tijdsvenster zodat DST-overgangen exact op de juiste kalenderdag vallen.
    const mid = row.start + Math.floor((row.end - row.start) / 2);
    if (brusselsDateIso(mid) !== dayIso) continue;
    const candidate = toNumber(row.max ?? row.state ?? row.mean);
    if (candidate !== null && (best === null || candidate > best)) {
      best = candidate;
    }
  }
  return best !== null ? Math.round(best) : null;
}

async function buildSnapshot(now: Date): Promise<GarminSnapshot> {
  const days = buildLastSevenDays(now);
  const startIso = new Date(now.getTime() - 8 * 24 * 3600_000).toISOString();

  const [bundle, allStates] = await Promise.all([
    fetchHaGarminRegistryAndStats(startIso),
    haGet<HaState[]>('/api/states'),
  ]);

  const stateById = new Map<string, HaState>();
  for (const s of allStates) {
    stateById.set(s.entity_id, s);
  }

  const activeEntries = bundle.entries
    .filter((e) => !e.disabled_by)
    .sort((a, b) => (a.created_at ?? 0) - (b.created_at ?? 0) || a.entry_id.localeCompare(b.entry_id));

  const todayIso = days[days.length - 1]?.iso ?? brusselsDateIso(now.getTime());
  const yesterdayIso = days[days.length - 2]?.iso ?? '';

  const athletes: GarminAthlete[] = activeEntries.map((entry) => {
    const device = bundle.devices.find((d) => d.config_entries?.includes(entry.entry_id));
    const deviceName = device?.name_by_user || device?.name || null;

    const entityBySuffix = new Map<string, string>();
    const prefix = `${entry.entry_id}_`;
    for (const ent of bundle.entities) {
      if (ent.config_entry_id !== entry.entry_id || ent.disabled_by) continue;
      if (!ent.unique_id || !ent.unique_id.startsWith(prefix)) continue;
      const suffix = ent.unique_id.slice(prefix.length);
      entityBySuffix.set(suffix, ent.entity_id);
    }

    const getState = (suffix: string): HaState | undefined => {
      const entityId = entityBySuffix.get(suffix);
      return entityId ? stateById.get(entityId) : undefined;
    };

    const steps = stateNumber(getState('totalSteps'));
    const yesterdaySteps = stateNumber(getState('yesterdaySteps'));
    const sleepScoreState = getState('sleepScore');
    const sleepScore = stateNumber(sleepScoreState);
    const bodyBatteryHighest = stateNumber(getState('bodyBatteryHighestValue'));
    const activeCalories = stateNumber(getState('activeKilocalories'));

    const stepsEntityId = entityBySuffix.get('totalSteps');
    const sleepEntityId = entityBySuffix.get('sleepScore');
    const bbEntityId = entityBySuffix.get('bodyBatteryHighestValue');
    const kcalEntityId = entityBySuffix.get('activeKilocalories');

    const daily7d: GarminDailyPoint[] = days.map(({ iso, label }) => {
      let daySteps = statDayValue(bundle.stats, stepsEntityId, iso);
      let daySleep = statDayValue(bundle.stats, sleepEntityId, iso);
      let dayBbMax = statDayValue(bundle.stats, bbEntityId, iso);
      let dayKcal = statDayValue(bundle.stats, kcalEntityId, iso);

      if (iso === todayIso) {
        if (steps !== null) daySteps = Math.max(daySteps ?? 0, Math.round(steps));
        if (sleepScore !== null) daySleep = Math.round(sleepScore);
        if (bodyBatteryHighest !== null) dayBbMax = Math.max(dayBbMax ?? 0, Math.round(bodyBatteryHighest));
        if (activeCalories !== null) dayKcal = Math.max(dayKcal ?? 0, Math.round(activeCalories));
      } else if (iso === yesterdayIso) {
        if (daySteps === null && yesterdaySteps !== null) daySteps = Math.round(yesterdaySteps);
      }

      return {
        date: iso,
        label,
        steps: daySteps,
        sleepScore: daySleep,
        bodyBatteryMax: dayBbMax,
        activeCalories: dayKcal,
      };
    });

    const sleepQualRaw = sleepScoreState?.attributes?.qualifier;

    return {
      id: entry.entry_id,
      defaultName: deriveAthleteName(deviceName, entry.title),
      accountLabel: entry.title,
      lastSynced: stateText(getState('lastSyncTimestamp')) ?? getState('totalSteps')?.last_updated ?? null,
      daily: {
        steps,
        stepGoal: stateNumber(getState('dailyStepGoal')),
        yesterdaySteps,
        weeklyStepAvg: stateNumber(getState('weeklyStepAvg')),
        distanceMeters: toMeters(getState('totalDistanceMeters')),
        yesterdayDistanceMeters: toMeters(getState('yesterdayDistance')),
        weeklyDistanceMetersAvg: toMeters(getState('weeklyDistanceAvg')),
        activeCalories,
        totalCalories: stateNumber(getState('totalKilocalories')),
        floorsAscended: stateNumber(getState('floorsAscended')),
        floorsGoal: stateNumber(getState('userFloorsAscendedGoal')),
        intensityMinutes: stateNumber(getState('totalIntensityMinutes')),
        intensityGoal: stateNumber(getState('intensityMinutesGoal')),
        activeMinutes: toMinutes(getState('activeMinutes')),
      },
      recovery: {
        sleepScore,
        sleepQualifier: toText(sleepQualRaw),
        sleepTotalMinutes: toMinutes(getState('sleepTimeMinutes')),
        sleepNeedMinutes: toMinutes(getState('sleepNeed')),
        deepSleepMinutes: toMinutes(getState('deepSleepMinutes')),
        lightSleepMinutes: toMinutes(getState('lightSleepMinutes')),
        remSleepMinutes: toMinutes(getState('remSleepMinutes')),
        awakeMinutes: toMinutes(getState('measurableAwakeDurationMinutes')),
        bedtime: stateText(getState('bedtime')),
        wakeTime: stateText(getState('wakeTime')),
        bodyBattery: stateNumber(getState('bodyBatteryMostRecentValue')),
        bodyBatteryHighest,
        bodyBatteryLowest: stateNumber(getState('bodyBatteryLowestValue')),
        bodyBatteryCharged: stateNumber(getState('bodyBatteryChargedValue')),
        bodyBatteryDrained: stateNumber(getState('bodyBatteryDrainedValue')),
        stressAvg: stateNumber(getState('averageStressLevel')),
        stressMax: stateNumber(getState('maxStressLevel')),
        restStressPct: stateNumber(getState('restStressPercentage')),
        restingHr: stateNumber(getState('restingHeartRate')),
        restingHr7dAvg: stateNumber(getState('lastSevenDaysAvgRestingHeartRate')),
        hrvStatus: stateText(getState('hrvStatusText')),
        hrvLastNight: stateNumber(getState('hrvLastNightAvg')),
        hrvWeeklyAvg: stateNumber(getState('hrvWeeklyAvg')),
        spo2Avg: stateNumber(getState('averageSpo2')),
      },
      fitness: {
        trainingReadiness: stateNumber(getState('trainingReadiness')),
        trainingStatus: stateText(getState('trainingStatus')),
        vo2Max: stateNumber(getState('vo2Max')),
        fitnessAge: stateNumber(getState('fitnessAge')),
        chronologicalAge: stateNumber(getState('chronologicalAge')),
        enduranceScore: stateNumber(getState('enduranceScore')),
        badges: stateNumber(getState('badges')),
        userLevel: stateNumber(getState('userLevel')),
        todayWorkout: stateText(getState('todayScheduledWorkout')),
        nextWorkout: stateText(getState('nextScheduledWorkout')),
        goalEvent: parseGoalEvent(getState('trainingPlanGoalEvent')),
      },
      activities: mergeActivities(
        parseActivities(getState('lastActivities')),
        parseSingleActivity(getState('lastActivity')),
      ),
      daily7d,
    };
  });

  const currentYear = Number(todayIso.slice(0, 4)) || now.getUTCFullYear();
  const liveByAthlete = new Map<string, GarminActivity[]>();
  for (const athlete of athletes) {
    liveByAthlete.set(athlete.id, athlete.activities);
  }

  const synced = await syncAndLoadYearlyActivities(currentYear, liveByAthlete);
  for (const athlete of athletes) {
    const yearActs = synced.byAthlete.get(athlete.id) ?? [];
    athlete.yearly = buildYearlyActivityStats(yearActs, currentYear, now);
  }

  return {
    updatedAt: now.toISOString(),
    athletes,
    yearlyChallenge: {
      year: currentYear,
      goal: YEARLY_ACTIVITY_GOAL,
      persisted: synced.persisted,
    },
  };
}

export async function GET(request: Request) {
  if (!haConfig()) {
    return NextResponse.json({ error: 'Home Assistant is niet geconfigureerd' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const fresh = searchParams.get('fresh') === '1';
  const now = new Date();

  if (!fresh && snapshotCache && now.getTime() - snapshotCache.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json(snapshotCache.data);
  }

  try {
    const data = await buildSnapshot(now);
    snapshotCache = { fetchedAt: now.getTime(), data };
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Garmin-gegevens konden niet opgehaald worden';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
