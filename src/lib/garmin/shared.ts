export type GarminActivity = {
  id: string;
  name: string;
  type: string;
  startTime: string;
  distanceMeters: number;
  durationSeconds: number;
  calories: number | null;
  averageHr: number | null;
  maxHr: number | null;
  elevationGain: number | null;
  steps: number | null;
};

export type GarminGoalEvent = {
  name: string;
  date: string | null;
  daysUntil: number | null;
  targetDistanceKm: number | null;
  eventType: string | null;
};

export type GarminDailyPoint = {
  date: string;
  label: string;
  steps: number | null;
  sleepScore: number | null;
  bodyBatteryMax: number | null;
  activeCalories: number | null;
};

export type GarminActivityTypeCount = {
  type: string;
  count: number;
};

export type GarminYearlyStats = {
  year: number;
  count: number;
  todayCount: number;
  distanceKm: number;
  durationMinutes: number;
  calories: number;
  byType: GarminActivityTypeCount[];
};

export type GarminAthlete = {
  id: string;
  defaultName: string;
  accountLabel: string;
  lastSynced: string | null;
  daily: {
    steps: number | null;
    stepGoal: number | null;
    yesterdaySteps: number | null;
    weeklyStepAvg: number | null;
    distanceMeters: number | null;
    yesterdayDistanceMeters: number | null;
    weeklyDistanceMetersAvg: number | null;
    activeCalories: number | null;
    totalCalories: number | null;
    floorsAscended: number | null;
    floorsGoal: number | null;
    intensityMinutes: number | null;
    intensityGoal: number | null;
    activeMinutes: number | null;
  };
  recovery: {
    sleepScore: number | null;
    sleepQualifier: string | null;
    sleepTotalMinutes: number | null;
    sleepNeedMinutes: number | null;
    deepSleepMinutes: number | null;
    lightSleepMinutes: number | null;
    remSleepMinutes: number | null;
    awakeMinutes: number | null;
    bedtime: string | null;
    wakeTime: string | null;
    bodyBattery: number | null;
    bodyBatteryHighest: number | null;
    bodyBatteryLowest: number | null;
    bodyBatteryCharged: number | null;
    bodyBatteryDrained: number | null;
    stressAvg: number | null;
    stressMax: number | null;
    restStressPct: number | null;
    restingHr: number | null;
    restingHr7dAvg: number | null;
    hrvStatus: string | null;
    hrvLastNight: number | null;
    hrvWeeklyAvg: number | null;
    spo2Avg: number | null;
  };
  fitness: {
    trainingReadiness: number | null;
    trainingStatus: string | null;
    vo2Max: number | null;
    fitnessAge: number | null;
    chronologicalAge: number | null;
    enduranceScore: number | null;
    badges: number | null;
    userLevel: number | null;
    todayWorkout: string | null;
    nextWorkout: string | null;
    goalEvent: GarminGoalEvent | null;
  };
  activities: GarminActivity[];
  yearly?: GarminYearlyStats;
  daily7d: GarminDailyPoint[];
};

export type GarminSnapshot = {
  updatedAt: string;
  athletes: GarminAthlete[];
  yearlyChallenge?: {
    year: number;
    goal: number;
    persisted: boolean;
  };
};

export const YEARLY_ACTIVITY_GOAL = 1000;

export type YearlyAthleteContribution = {
  athleteId: string;
  count: number;
  todayCount: number;
  shareOfGoalPct: number;
  shareOfTotalPct: number;
  distanceKm: number;
  durationMinutes: number;
  calories: number;
  byType: GarminActivityTypeCount[];
};

export type YearlyChallengeSummary = {
  year: number;
  goal: number;
  totalCount: number;
  todayTotalCount: number;
  remaining: number;
  percentOfGoal: number;
  dayOfYear: number;
  daysInYear: number;
  expectedByToday: number;
  paceDelta: number;
  neededPerDay: number;
  projectedYearEnd: number;
  perAthlete: YearlyAthleteContribution[];
};

export type WeeklyActivitySummary = {
  workoutCount: number;
  totalDistanceKm: number;
  totalDurationMinutes: number;
  totalCalories: number;
};

export type DuelRow = {
  key: string;
  label: string;
  icon: string;
  valueA: number | null;
  valueB: number | null;
  formattedA: string;
  formattedB: string;
  higherIsBetter: boolean;
  winner: 'a' | 'b' | 'tie' | null;
};

export type WeeklyScoreboard = {
  scoreA: number;
  scoreB: number;
  ties: number;
  leader: 'a' | 'b' | 'tie' | null;
  rows: DuelRow[];
};

const nl = (value: number, digits: number) =>
  value.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function formatInt(value: number | null): string {
  return value === null ? '–' : Math.round(value).toLocaleString('nl-BE');
}

export function formatKm(meters: number | null, digits = 1): string {
  if (meters === null) return '–';
  return `${nl(meters / 1000, digits)} km`;
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '–';
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h}u ${String(m).padStart(2, '0')}m`;
}

export function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '–';
  const totalMin = Math.round(seconds / 60);
  return formatDurationMinutes(totalMin);
}

/**
 * Berekent looptempo in min:sec / km (enkel zinvol bij lopen/wandelen met afstand >= 200 m).
 */
export function formatPace(distanceMeters: number, durationSeconds: number, activityType: string): string | null {
  if (distanceMeters < 200 || durationSeconds <= 0) return null;
  const km = distanceMeters / 1000;
  const lower = activityType.toLowerCase();
  if (lower.includes('cycl') || lower.includes('bik') || lower.includes('fiets')) {
    const kmh = km / (durationSeconds / 3600);
    return `${nl(kmh, 1)} km/u`;
  }
  const secPerKm = Math.round(durationSeconds / km);
  const m = Math.floor(secPerKm / 60);
  const s = secPerKm % 60;
  if (m > 30) return null;
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

export function activityTypeMeta(type: string): { icon: string; label: string } {
  const t = type.toLowerCase();
  if (t.includes('run') || t.includes('loop')) return { icon: '🏃', label: 'Hardlopen' };
  if (t.includes('walk') || t.includes('wandel') || t.includes('hik')) return { icon: '🚶', label: 'Wandelen' };
  if (t.includes('cycl') || t.includes('bik') || t.includes('fiets')) return { icon: '🚴', label: 'Fietsen' };
  if (t.includes('swim') || t.includes('zwem')) return { icon: '🏊', label: 'Zwemmen' };
  if (t.includes('strength') || t.includes('fitness') || t.includes('gym')) return { icon: '🏋️', label: 'Kracht' };
  if (t.includes('row') || t.includes('roei')) return { icon: '🚣', label: 'Roeien' };
  if (t.includes('yoga') || t.includes('pilates')) return { icon: '🧘', label: 'Yoga' };
  return { icon: '🏅', label: type.replace(/_/g, ' ') };
}

export function translateTrainingStatus(status: string | null): string {
  if (!status) return '–';
  const map: Record<string, string> = {
    productive: 'Productief',
    peaking: 'Pieken',
    maintaining: 'Behouden',
    recovery: 'Herstel',
    unproductive: 'Onproductief',
    detraining: 'Afnemend',
    overreaching: 'Overbelast',
    strained: 'Gespannen',
  };
  return map[status.toLowerCase()] ?? status;
}

export function translateHrvStatus(status: string | null): string {
  if (!status) return '–';
  const map: Record<string, string> = {
    balanced: 'In balans',
    unbalanced: 'Uit balans',
    low: 'Laag',
    poor: 'Zwak',
  };
  return map[status.toLowerCase()] ?? status;
}

/**
 * Leidt een nette voornaam af uit de HA-apparaatnaam (bv. "Garmin Sarah" -> "Sarah")
 * of het e-mailadres van de Garmin Connect-integratie (bv. "jasperdebie@hotmail.com" -> "Jasper").
 */
export function deriveAthleteName(deviceName: string | null | undefined, entryTitle: string): string {
  const cleanDevice = deviceName?.trim() ?? '';
  if (cleanDevice && !/^garmin(\s+connect)?$/i.test(cleanDevice)) {
    const stripped = cleanDevice.replace(/^garmin(\s+connect)?[\s:-]*/i, '').trim();
    if (stripped.length > 0) {
      return stripped.charAt(0).toUpperCase() + stripped.slice(1);
    }
  }

  const local = entryTitle.split('@')[0]?.trim() ?? '';
  if (local) {
    // Splits op punt/underscore/streepje of camelCase, of neem het eerste woord (bv. jasperdebie -> Jasperdebie of eerste deel).
    const firstPart = local.split(/[._-]+/)[0] ?? local;
    const pretty = firstPart.length > 0 ? firstPart.charAt(0).toUpperCase() + firstPart.slice(1) : entryTitle;
    return pretty;
  }

  return 'Sporter';
}

/**
 * Berekent totalen van alle sportactiviteiten in de laatste 7 dagen.
 */
export function computeWeeklyActivityStats(activities: GarminActivity[], now: Date): WeeklyActivitySummary {
  const cutoffMs = now.getTime() - 7 * 24 * 3600_000;
  let workoutCount = 0;
  let totalMeters = 0;
  let totalSeconds = 0;
  let totalCalories = 0;

  for (const act of activities) {
    const ts = Date.parse(act.startTime);
    if (!Number.isFinite(ts) || ts < cutoffMs) continue;
    workoutCount++;
    totalMeters += Math.max(0, act.distanceMeters);
    totalSeconds += Math.max(0, act.durationSeconds);
    totalCalories += Math.max(0, act.calories ?? 0);
  }

  return {
    workoutCount,
    totalDistanceKm: Math.round((totalMeters / 1000) * 10) / 10,
    totalDurationMinutes: Math.round(totalSeconds / 60),
    totalCalories: Math.round(totalCalories),
  };
}

function getBrusselsDateParts(date: Date): { year: number; month: number; day: number; iso: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const m = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1);
  const d = Number(parts.find((p) => p.type === 'day')?.value ?? date.getUTCDate());
  return {
    year: y,
    month: m,
    day: d,
    iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

/**
 * Aggregeert alle unieke activiteiten van een sporter binnen een specifiek Belgisch kalenderjaar.
 */
export function buildYearlyActivityStats(
  activities: GarminActivity[],
  year: number,
  now: Date,
): GarminYearlyStats {
  const todayIso = getBrusselsDateParts(now).iso;
  const unique = new Map<string, GarminActivity>();
  for (const act of activities) {
    const ts = Date.parse(act.startTime);
    if (!Number.isFinite(ts)) continue;
    const p = getBrusselsDateParts(new Date(ts));
    if (p.year !== year) continue;
    if (!unique.has(act.id)) {
      unique.set(act.id, act);
    }
  }

  let todayCount = 0;
  let totalMeters = 0;
  let totalSeconds = 0;
  let totalCalories = 0;
  const typeCounts = new Map<string, number>();

  for (const act of unique.values()) {
    const p = getBrusselsDateParts(new Date(Date.parse(act.startTime)));
    if (p.iso === todayIso) todayCount++;
    totalMeters += Math.max(0, act.distanceMeters);
    totalSeconds += Math.max(0, act.durationSeconds);
    totalCalories += Math.max(0, act.calories ?? 0);
    const key = act.type || 'sport';
    typeCounts.set(key, (typeCounts.get(key) ?? 0) + 1);
  }

  const byType: GarminActivityTypeCount[] = Array.from(typeCounts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

  return {
    year,
    count: unique.size,
    todayCount,
    distanceKm: Math.round((totalMeters / 1000) * 10) / 10,
    durationMinutes: Math.round(totalSeconds / 60),
    calories: Math.round(totalCalories),
    byType,
  };
}

/**
 * Berekent het gezamenlijke jaardoel (standaard 1.000 activiteiten samen in het huidige jaar).
 */
export function computeYearlyChallenge(
  athletes: GarminAthlete[],
  year: number,
  now: Date,
  goal: number = YEARLY_ACTIVITY_GOAL,
): YearlyChallengeSummary {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInYear = isLeap ? 366 : 365;
  const today = getBrusselsDateParts(now);

  let dayOfYear = 1;
  if (today.year > year) {
    dayOfYear = daysInYear;
  } else if (today.year === year) {
    const startOfYearUtc = Date.UTC(year, 0, 1);
    const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
    dayOfYear = Math.min(daysInYear, Math.max(1, Math.floor((todayUtc - startOfYearUtc) / 86_400_000) + 1));
  }

  const perStats = athletes.map((a) => ({
    athleteId: a.id,
    stats: a.yearly && a.yearly.year === year ? a.yearly : buildYearlyActivityStats(a.activities, year, now),
  }));

  const totalCount = perStats.reduce((sum, item) => sum + item.stats.count, 0);
  const todayTotalCount = perStats.reduce((sum, item) => sum + item.stats.todayCount, 0);
  const safeGoal = Math.max(1, goal);
  const remaining = Math.max(0, safeGoal - totalCount);
  const percentOfGoal = Math.min(100, Math.round((totalCount / safeGoal) * 1000) / 10);

  const expectedByToday = Math.round(((safeGoal * dayOfYear) / daysInYear) * 10) / 10;
  const paceDelta = Math.round((totalCount - expectedByToday) * 10) / 10;
  const remainingDays = Math.max(1, daysInYear - dayOfYear + 1);
  const neededPerDay = Math.round((remaining / remainingDays) * 100) / 100;
  const projectedYearEnd = Math.round((totalCount / dayOfYear) * daysInYear);

  const perAthlete: YearlyAthleteContribution[] = perStats.map(({ athleteId, stats }) => ({
    athleteId,
    count: stats.count,
    todayCount: stats.todayCount,
    shareOfGoalPct: Math.round((stats.count / safeGoal) * 1000) / 10,
    shareOfTotalPct: totalCount > 0 ? Math.round((stats.count / totalCount) * 1000) / 10 : 0,
    distanceKm: stats.distanceKm,
    durationMinutes: stats.durationMinutes,
    calories: stats.calories,
    byType: stats.byType,
  }));

  return {
    year,
    goal: safeGoal,
    totalCount,
    todayTotalCount,
    remaining,
    percentOfGoal,
    dayOfYear,
    daysInYear,
    expectedByToday,
    paceDelta,
    neededPerDay,
    projectedYearEnd,
    perAthlete,
  };
}

export function compareMetric(
  valueA: number | null,
  valueB: number | null,
  higherIsBetter: boolean = true,
  epsilon: number = 0.01,
): 'a' | 'b' | 'tie' | null {
  if (valueA === null || valueB === null) return null;
  if (Math.abs(valueA - valueB) <= epsilon) return 'tie';
  if (higherIsBetter) return valueA > valueB ? 'a' : 'b';
  return valueA < valueB ? 'a' : 'b';
}

function makeRow(
  key: string,
  label: string,
  icon: string,
  valueA: number | null,
  valueB: number | null,
  fmt: (v: number | null) => string,
  higherIsBetter: boolean = true,
): DuelRow {
  return {
    key,
    label,
    icon,
    valueA,
    valueB,
    formattedA: fmt(valueA),
    formattedB: fmt(valueB),
    higherIsBetter,
    winner: compareMetric(valueA, valueB, higherIsBetter),
  };
}

/**
 * Head-to-head vergelijkingsrijen voor het dagelijkse duel.
 */
export function buildDailyDuelRows(a: GarminAthlete, b: GarminAthlete): DuelRow[] {
  return [
    makeRow('steps', 'Stappen vandaag', '👟', a.daily.steps, b.daily.steps, formatInt, true),
    makeRow('yesterdaySteps', 'Stappen gisteren', '📅', a.daily.yesterdaySteps, b.daily.yesterdaySteps, formatInt, true),
    makeRow('distance', 'Afstand vandaag', '📍', a.daily.distanceMeters, b.daily.distanceMeters, (v) => formatKm(v, 2), true),
    makeRow(
      'activeCalories',
      'Actieve calorieën',
      '🔥',
      a.daily.activeCalories,
      b.daily.activeCalories,
      (v) => (v === null ? '–' : `${formatInt(v)} kcal`),
      true,
    ),
    makeRow(
      'intensityMinutes',
      'Intensiteitsminuten',
      '⚡',
      a.daily.intensityMinutes,
      b.daily.intensityMinutes,
      (v) => (v === null ? '–' : `${formatInt(v)} min`),
      true,
    ),
    makeRow(
      'floors',
      'Trappen beklommen',
      '🪜',
      a.daily.floorsAscended,
      b.daily.floorsAscended,
      (v) => (v === null ? '–' : `${formatInt(v)}`),
      true,
    ),
  ];
}

/**
 * Head-to-head vergelijkingsrijen voor slaap & herstel.
 */
export function buildRecoveryDuelRows(a: GarminAthlete, b: GarminAthlete): DuelRow[] {
  return [
    makeRow(
      'sleepScore',
      'Slaapscore',
      '😴',
      a.recovery.sleepScore,
      b.recovery.sleepScore,
      (v) => (v === null ? '–' : `${Math.round(v)}/100`),
      true,
    ),
    makeRow(
      'sleepDuration',
      'Slaapduur',
      '🛏️',
      a.recovery.sleepTotalMinutes,
      b.recovery.sleepTotalMinutes,
      formatDurationMinutes,
      true,
    ),
    makeRow(
      'bodyBattery',
      'Body Battery',
      '🔋',
      a.recovery.bodyBattery,
      b.recovery.bodyBattery,
      (v) => (v === null ? '–' : `${Math.round(v)}%`),
      true,
    ),
    makeRow(
      'stress',
      'Gem. stress (lager wint)',
      '🧘',
      a.recovery.stressAvg,
      b.recovery.stressAvg,
      (v) => (v === null ? '–' : `${Math.round(v)}`),
      false,
    ),
    makeRow(
      'restingHr',
      'Rusthartslag (lager wint)',
      '❤️',
      a.recovery.restingHr,
      b.recovery.restingHr,
      (v) => (v === null ? '–' : `${Math.round(v)} bpm`),
      false,
    ),
    makeRow(
      'readiness',
      'Training Readiness',
      '🎯',
      a.fitness.trainingReadiness,
      b.fitness.trainingReadiness,
      (v) => (v === null ? '–' : `${Math.round(v)}%`),
      true,
    ),
    makeRow(
      'vo2Max',
      'VO2 max',
      '🫁',
      a.fitness.vo2Max,
      b.fitness.vo2Max,
      (v) => (v === null ? '–' : nl(v, 1)),
      true,
    ),
    makeRow(
      'fitnessAge',
      'Fitnessleeftijd (lager wint)',
      '⏳',
      a.fitness.fitnessAge,
      b.fitness.fitnessAge,
      (v) => (v === null ? '–' : `${nl(v, 1)} jr`),
      false,
    ),
  ];
}

/**
 * 7-dagen scorebord ("Wie wint deze week?") over 6 evenwichtige categorieën.
 */
export function computeWeeklyScoreboard(a: GarminAthlete, b: GarminAthlete, now: Date): WeeklyScoreboard {
  const actA = computeWeeklyActivityStats(a.activities, now);
  const actB = computeWeeklyActivityStats(b.activities, now);

  const avgSleep = (athlete: GarminAthlete) => {
    const scores = athlete.daily7d.map((d) => d.sleepScore).filter((s): s is number => s !== null);
    if (scores.length > 0) return Math.round(scores.reduce((s, x) => s + x, 0) / scores.length);
    return athlete.recovery.sleepScore;
  };

  const rows: DuelRow[] = [
    makeRow('weeklySteps', 'Gem. stappen / dag (7d)', '👟', a.daily.weeklyStepAvg, b.daily.weeklyStepAvg, formatInt, true),
    makeRow(
      'weeklyDistance',
      'Gem. afstand / dag (7d)',
      '📍',
      a.daily.weeklyDistanceMetersAvg,
      b.daily.weeklyDistanceMetersAvg,
      (v) => formatKm(v, 1),
      true,
    ),
    makeRow(
      'workoutKm',
      'Sportafstand (7d)',
      '🏃',
      actA.totalDistanceKm,
      actB.totalDistanceKm,
      (v) => (v === null ? '–' : `${nl(v, 1)} km`),
      true,
    ),
    makeRow(
      'workoutCount',
      'Workouts (7d)',
      '🏅',
      actA.workoutCount,
      actB.workoutCount,
      (v) => (v === null ? '–' : `${Math.round(v)}×`),
      true,
    ),
    makeRow(
      'sleep7d',
      'Slaapscore',
      '😴',
      avgSleep(a),
      avgSleep(b),
      (v) => (v === null ? '–' : `${Math.round(v)}/100`),
      true,
    ),
    makeRow(
      'rhr7d',
      'Rusthartslag 7d (lager wint)',
      '❤️',
      a.recovery.restingHr7dAvg ?? a.recovery.restingHr,
      b.recovery.restingHr7dAvg ?? b.recovery.restingHr,
      (v) => (v === null ? '–' : `${Math.round(v)} bpm`),
      false,
    ),
  ];

  let scoreA = 0;
  let scoreB = 0;
  let ties = 0;
  for (const r of rows) {
    if (r.winner === 'a') scoreA++;
    else if (r.winner === 'b') scoreB++;
    else if (r.winner === 'tie') ties++;
  }

  const leader: WeeklyScoreboard['leader'] =
    scoreA === 0 && scoreB === 0 && ties === 0
      ? null
      : scoreA > scoreB
        ? 'a'
        : scoreB > scoreA
          ? 'b'
          : 'tie';

  return { scoreA, scoreB, ties, leader, rows };
}
