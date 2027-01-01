'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { useGarmin } from '@/lib/hooks/useGarmin';
import {
  activityTypeMeta,
  buildDailyDuelRows,
  buildRecoveryDuelRows,
  computeWeeklyActivityStats,
  computeWeeklyScoreboard,
  computeYearlyChallenge,
  formatDurationMinutes,
  formatDurationSeconds,
  formatInt,
  formatKm,
  formatPace,
  translateHrvStatus,
  translateTrainingStatus,
  YEARLY_ACTIVITY_GOAL,
  type DuelRow,
  type GarminActivity,
  type GarminAthlete,
  type YearlyChallengeSummary,
} from '@/lib/garmin/shared';

const NAMES_STORAGE_KEY = 'garmin:custom-names';

type TrendMetric = 'steps' | 'sleepScore' | 'bodyBatteryMax' | 'activeCalories';

const TREND_TABS: { key: TrendMetric; label: string; unit: string }[] = [
  { key: 'steps', label: 'Stappen', unit: '' },
  { key: 'sleepScore', label: 'Slaapscore', unit: '/100' },
  { key: 'bodyBatteryMax', label: 'Body Battery', unit: '%' },
  { key: 'activeCalories', label: 'Actieve kcal', unit: ' kcal' },
];

const SLEEP_QUALIFIER_NL: Record<string, string> = {
  excellent: 'Uitstekend',
  good: 'Goed',
  fair: 'Redelijk',
  poor: 'Zwak',
};

function readStoredNames(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(NAMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) clean[k] = v.trim();
    }
    return clean;
  } catch {
    return {};
  }
}

function formatClockTime(iso: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' });
}

function formatActivityDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('nl-BE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatEventDate(iso: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatRelativeSync(iso: string | null): string {
  if (!iso) return 'Nog niet gesynct';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Onbekend';
  const diffMin = Math.max(0, Math.round((Date.now() - dt.getTime()) / 60_000));
  if (diffMin < 1) return 'Zojuist gesynct';
  if (diffMin < 60) return `${diffMin} min geleden`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h < 24) return m > 0 ? `${h}u ${m}m geleden` : `${h}u geleden`;
  return dt.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function pctOf(value: number | null, goal: number | null): number | null {
  if (value === null || goal === null || goal <= 0) return null;
  return Math.round((value / goal) * 100);
}

function sleepScoreTone(score: number | null): string {
  if (score === null) return 'bg-gray-100 text-gray-600';
  if (score >= 80) return 'bg-emerald-100 text-emerald-800';
  if (score >= 60) return 'bg-sky-100 text-sky-800';
  if (score >= 45) return 'bg-amber-100 text-amber-800';
  return 'bg-rose-100 text-rose-800';
}

function bodyBatteryColor(val: number | null): string {
  if (val === null) return 'bg-gray-300';
  if (val >= 70) return 'bg-emerald-500';
  if (val >= 35) return 'bg-sky-500';
  return 'bg-amber-500';
}

function SleepStagesBar({ athlete }: { athlete: GarminAthlete }) {
  const deep = athlete.recovery.deepSleepMinutes ?? 0;
  const light = athlete.recovery.lightSleepMinutes ?? 0;
  const rem = athlete.recovery.remSleepMinutes ?? 0;
  const awake = athlete.recovery.awakeMinutes ?? 0;
  const total = deep + light + rem + awake;

  if (total <= 0) {
    return <p className="text-xs text-gray-400">Nog geen slaapfases bekend</p>;
  }

  const segs = [
    { key: 'deep', label: 'Diep', min: deep, color: 'bg-indigo-600', dot: 'bg-indigo-600' },
    { key: 'rem', label: 'REM', min: rem, color: 'bg-purple-500', dot: 'bg-purple-500' },
    { key: 'light', label: 'Licht', min: light, color: 'bg-sky-400', dot: 'bg-sky-400' },
    { key: 'awake', label: 'Wakker', min: awake, color: 'bg-amber-400', dot: 'bg-amber-400' },
  ].filter((s) => s.min > 0);

  return (
    <div className="space-y-1.5">
      <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-gray-100">
        {segs.map((s) => (
          <div
            key={s.key}
            className={`${s.color} h-full`}
            style={{ width: `${(s.min / total) * 100}%` }}
            title={`${s.label}: ${formatDurationMinutes(s.min)}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600">
        {segs.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1">
            <span className={`w-2 h-2 rounded-full ${s.dot}`} />
            {s.label} {formatDurationMinutes(s.min)}
          </span>
        ))}
      </div>
    </div>
  );
}

function DuelBarRow({
  row,
  nameA,
  nameB,
}: {
  row: DuelRow;
  nameA: string;
  nameB: string;
}) {
  const maxVal = Math.max(row.valueA ?? 0, row.valueB ?? 0, 1);
  const pctA = row.valueA !== null ? Math.max(6, Math.round((row.valueA / maxVal) * 100)) : 0;
  const pctB = row.valueB !== null ? Math.max(6, Math.round((row.valueB / maxVal) * 100)) : 0;

  return (
    <div className="py-2.5 border-b border-gray-100 last:border-b-0 space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className={`font-semibold tabular-nums ${row.winner === 'a' ? 'text-sky-700' : 'text-gray-700'}`}>
          {row.winner === 'a' ? '🏆 ' : ''}
          {row.formattedA}
        </span>
        <span className="text-gray-500 font-medium text-center px-2">
          {row.icon} {row.label}
        </span>
        <span className={`font-semibold tabular-nums ${row.winner === 'b' ? 'text-rose-700' : 'text-gray-700'}`}>
          {row.formattedB}
          {row.winner === 'b' ? ' 🏆' : ''}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 items-center">
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden flex justify-end" title={`${nameA}: ${row.formattedA}`}>
          <div
            className={`h-full rounded-full transition-all ${row.winner === 'a' ? 'bg-sky-500' : 'bg-sky-300'}`}
            style={{ width: `${pctA}%` }}
          />
        </div>
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden" title={`${nameB}: ${row.formattedB}`}>
          <div
            className={`h-full rounded-full transition-all ${row.winner === 'b' ? 'bg-rose-500' : 'bg-rose-300'}`}
            style={{ width: `${pctB}%` }}
          />
        </div>
      </div>
    </div>
  );
}

const ATHLETE_PALETTES = [
  {
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
    badge: 'bg-sky-100 text-sky-800',
    card: 'border-sky-200 bg-sky-50/60',
    text: 'text-sky-700',
  },
  {
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    badge: 'bg-rose-100 text-rose-800',
    card: 'border-rose-200 bg-rose-50/60',
    text: 'text-rose-700',
  },
  {
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-100 text-emerald-800',
    card: 'border-emerald-200 bg-emerald-50/60',
    text: 'text-emerald-700',
  },
] as const;

function YearlyChallengeCard({
  summary,
  athletes,
  displayName,
  persisted,
}: {
  summary: YearlyChallengeSummary;
  athletes: GarminAthlete[];
  displayName: (a: GarminAthlete) => string;
  persisted: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const athleteMap = new Map(athletes.map((a) => [a.id, a]));
  const rawTotalPct = (summary.totalCount / summary.goal) * 100;
  // Bij een heel kleine stand aan het begin van het jaar geven we een minimale zichtbare breedte
  // zodat beide kleuren meteen goed zichtbaar zijn in de balk van 1.000.
  const visualTotalPct = summary.totalCount === 0 ? 0 : Math.min(100, Math.max(3.5, rawTotalPct));

  const segments = summary.perAthlete.map((item, idx) => {
    const palette = ATHLETE_PALETTES[idx % ATHLETE_PALETTES.length];
    const athlete = athleteMap.get(item.athleteId);
    const name = athlete ? displayName(athlete) : `Sporter ${idx + 1}`;
    const widthPct =
      summary.totalCount > 0 ? (item.count / summary.totalCount) * visualTotalPct : 0;
    return { ...item, name, palette, widthPct };
  });

  const paceOnTrack = summary.paceDelta >= -0.5;
  const pacePct = Math.min(100, Math.max(0, (summary.expectedByToday / summary.goal) * 100));
  const nlDec = (n: number, digits = 1) =>
    n.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

  return (
    <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50/50 via-white to-rose-50/40 p-0 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full text-left p-4 space-y-3 hover:bg-white/60 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-gray-900">
                🎯 {summary.year} Doel: {formatInt(summary.goal)} activiteiten
              </h2>
              {summary.todayTotalCount > 0 && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 tabular-nums">
                  +{summary.todayTotalCount} vandaag
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Samen naar {formatInt(summary.goal)} workouts · nog {formatInt(summary.remaining)} te gaan
            </p>
          </div>

          <div className="text-right shrink-0">
            <p className="text-2xl font-extrabold text-gray-900 tabular-nums leading-none">
              {formatInt(summary.totalCount)}
              <span className="text-sm font-semibold text-gray-400"> / {formatInt(summary.goal)}</span>
            </p>
            <p
              className={`text-[11px] font-semibold tabular-nums mt-1 ${
                paceOnTrack ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {nlDec(summary.percentOfGoal, 1)}% ·{' '}
              {summary.paceDelta >= 0
                ? `+${nlDec(summary.paceDelta, 1)} op schema`
                : `${nlDec(summary.paceDelta, 1)} op schema`}
            </p>
          </div>
        </div>

        {/* Gestapelde 1.000-balk met ieders kleur */}
        <div className="space-y-1.5">
          <div className="relative h-5 w-full rounded-full bg-gray-100 border border-gray-200/80 overflow-hidden flex">
            {segments.map((seg) =>
              seg.count > 0 ? (
                <div
                  key={seg.athleteId}
                  className={`${seg.palette.bar} h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full`}
                  style={{ width: `${seg.widthPct}%` }}
                  title={`${seg.name}: ${seg.count} (${nlDec(seg.shareOfGoalPct, 1)}% van ${formatInt(summary.goal)})`}
                />
              ) : null,
            )}
            {/* Subtiele 250 / 500 / 750 lijntjes */}
            {[25, 50, 75].map((mark) => (
              <span
                key={mark}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-gray-300/70"
                style={{ left: `${mark}%` }}
              />
            ))}
            {/* Dag-van-het-jaar schemalijn zodra we voorbij de eerste dagen zijn */}
            {summary.dayOfYear >= 5 && (
              <span
                aria-hidden="true"
                title={`Schema vandaag: ${nlDec(summary.expectedByToday, 0)} activiteiten`}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-gray-700/70"
                style={{ left: `${pacePct}%` }}
              />
            )}
          </div>

          <div className="flex justify-between text-[10px] text-gray-400 tabular-nums px-0.5">
            <span>0</span>
            <span>250</span>
            <span>500</span>
            <span>750</span>
            <span>{formatInt(summary.goal)}</span>
          </div>
        </div>

        {/* Legenda + tik-hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {segments.map((seg) => (
              <span key={seg.athleteId} className="inline-flex items-center gap-1.5 text-gray-700 font-medium tabular-nums">
                <span className={`w-2.5 h-2.5 rounded-full ${seg.palette.dot}`} />
                {seg.name}: <strong className="text-gray-900">{formatInt(seg.count)}</strong>
              </span>
            ))}
          </div>
          <span className="text-[11px] font-medium text-indigo-700">
            {expanded ? 'Verberg details ▴' : 'Tik voor details ▾'}
          </span>
        </div>
      </button>

      {/* Uitklapbare details per persoon */}
      {expanded && (
        <div className="border-t border-indigo-100 bg-white/80 px-4 py-3.5 space-y-3">
          <div className={`grid grid-cols-1 ${segments.length >= 2 ? 'sm:grid-cols-2' : ''} gap-3`}>
            {segments.map((seg) => (
              <div key={seg.athleteId} className={`rounded-xl border p-3 space-y-2 ${seg.palette.card}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${seg.palette.badge}`}>
                    {seg.name}
                  </span>
                  {seg.todayCount > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                      +{seg.todayCount} vandaag
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-extrabold text-gray-900 tabular-nums">
                    {formatInt(seg.count)}{' '}
                    <span className="text-xs font-medium text-gray-500">
                      {seg.count === 1 ? 'activiteit' : 'activiteiten'}
                    </span>
                  </p>
                  <span className={`text-xs font-semibold tabular-nums ${seg.palette.text}`}>
                    {summary.totalCount > 0 ? `${nlDec(seg.shareOfTotalPct, 1)}% van samen` : '0%'}
                  </span>
                </div>

                {/* Persoonlijke aandeelbalk t.o.v. gezamenlijk totaal */}
                <div className="h-1.5 w-full rounded-full bg-white/90 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${seg.palette.bar}`}
                    style={{ width: `${Math.min(100, seg.shareOfTotalPct)}%` }}
                  />
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-600 tabular-nums">
                  <span>🎯 {nlDec(seg.shareOfGoalPct, 1)}% van {formatInt(summary.goal)}</span>
                  <span>📍 {nlDec(seg.distanceKm, 1)} km</span>
                  <span>⏱️ {formatDurationMinutes(seg.durationMinutes)}</span>
                  {seg.calories > 0 && <span>🔥 {formatInt(seg.calories)} kcal</span>}
                </div>

                {seg.byType.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {seg.byType.slice(0, 5).map((t) => {
                      const meta = activityTypeMeta(t.type);
                      return (
                        <span
                          key={t.type}
                          className="inline-flex items-center gap-1 rounded-md bg-white/90 border border-gray-200/80 px-2 py-0.5 text-[11px] text-gray-700 tabular-nums"
                        >
                          {meta.icon} {meta.label} <strong>{t.count}×</strong>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-lg bg-gray-50 border border-gray-200/80 px-2.5 py-2">
              <p className="text-[10px] text-gray-500">📅 Dag van {summary.year}</p>
              <p className="text-sm font-bold text-gray-900 tabular-nums">
                {summary.dayOfYear} / {summary.daysInYear}
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 border border-gray-200/80 px-2.5 py-2">
              <p className="text-[10px] text-gray-500">🎯 Doel vandaag</p>
              <p className="text-sm font-bold text-gray-900 tabular-nums">
                {nlDec(summary.expectedByToday, 1)}
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 border border-gray-200/80 px-2.5 py-2">
              <p className="text-[10px] text-gray-500">⚡ Nodig samen</p>
              <p className="text-sm font-bold text-gray-900 tabular-nums">
                {nlDec(summary.neededPerDay, 2)} / dag
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 border border-gray-200/80 px-2.5 py-2">
              <p className="text-[10px] text-gray-500">📈 Huidig tempo</p>
              <p className="text-sm font-bold text-gray-900 tabular-nums">
                {formatInt(summary.projectedYearEnd)} / jaar
              </p>
            </div>
          </div>

          {!persisted && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              ℹ️ Draai migratie <code className="font-mono">041_garmin_activities.sql</code> in Postgres zodat alle {summary.year}-activiteiten blijvend bewaard worden (Home Assistant houdt enkel de laatste 10 per persoon bij).
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function RecoveryCardCompact({
  athlete,
  name,
  accent,
}: {
  athlete: GarminAthlete;
  name: string;
  accent: 'sky' | 'rose';
}) {
  const qual = athlete.recovery.sleepQualifier
    ? SLEEP_QUALIFIER_NL[athlete.recovery.sleepQualifier.toLowerCase()] ?? athlete.recovery.sleepQualifier
    : null;
  const bed = formatClockTime(athlete.recovery.bedtime);
  const wake = formatClockTime(athlete.recovery.wakeTime);
  const bb = athlete.recovery.bodyBattery;
  const borderClass = accent === 'sky' ? 'border-t-sky-500' : 'border-t-rose-500';
  const badgeClass = accent === 'sky' ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-800';

  return (
    <Card className={`border-t-4 ${borderClass} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badgeClass}`}>{name}</span>
        {athlete.recovery.sleepScore !== null && (
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${sleepScoreTone(athlete.recovery.sleepScore)}`}>
            Slaap {Math.round(athlete.recovery.sleepScore)}/100{qual ? ` · ${qual}` : ''}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-medium text-gray-800">
            😴 {formatDurationMinutes(athlete.recovery.sleepTotalMinutes)}
          </span>
          {bed && wake && <span className="text-gray-400">{bed} – {wake}</span>}
        </div>
        <SleepStagesBar athlete={athlete} />
      </div>

      <div className="pt-2 border-t border-gray-100 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-gray-700">🔋 Body Battery</span>
          <span className="font-bold text-gray-900 tabular-nums">{bb !== null ? `${Math.round(bb)}%` : '–'}</span>
        </div>
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full ${bodyBatteryColor(bb)}`} style={{ width: `${Math.min(100, Math.max(0, bb ?? 0))}%` }} />
        </div>
        <div className="flex justify-between text-[11px] text-gray-500">
          <span>
            {athlete.recovery.bodyBatteryCharged !== null ? `+${Math.round(athlete.recovery.bodyBatteryCharged)}` : '–'} /{' '}
            {athlete.recovery.bodyBatteryDrained !== null ? `-${Math.round(athlete.recovery.bodyBatteryDrained)}` : '–'}
          </span>
          <span>
            Laag {athlete.recovery.bodyBatteryLowest ?? '–'} · Hoog {athlete.recovery.bodyBatteryHighest ?? '–'}
          </span>
        </div>
      </div>

      <div className="pt-2 border-t border-gray-100 flex flex-wrap gap-1.5 text-[11px]">
        {athlete.recovery.hrvStatus && (
          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
            HRV: {translateHrvStatus(athlete.recovery.hrvStatus)}
            {athlete.recovery.hrvLastNight !== null ? ` (${Math.round(athlete.recovery.hrvLastNight)} ms)` : ''}
          </span>
        )}
        {athlete.fitness.trainingStatus && (
          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
            Vorm: {translateTrainingStatus(athlete.fitness.trainingStatus)}
          </span>
        )}
      </div>
    </Card>
  );
}

export default function GarminPage() {
  const { data, error, loading, refreshing, refetch } = useGarmin();
  const [customNames, setCustomNames] = useState<Record<string, string>>(readStoredNames);
  const [editingNames, setEditingNames] = useState(false);
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('steps');
  const [activityFilter, setActivityFilter] = useState<string>('all');
  const [showAllActivities, setShowAllActivities] = useState(false);

  const athletes = useMemo(() => data?.athletes ?? [], [data]);
  const isDuel = athletes.length >= 2;
  const athleteA = athletes[0] ?? null;
  const athleteB = athletes[1] ?? null;

  const displayName = (athlete: GarminAthlete) => customNames[athlete.id]?.trim() || athlete.defaultName;

  const now = useMemo(() => (data ? new Date(data.updatedAt) : new Date()), [data]);

  const yearlyYear = data?.yearlyChallenge?.year ?? now.getFullYear();
  const yearlyGoal = data?.yearlyChallenge?.goal ?? YEARLY_ACTIVITY_GOAL;
  const yearlyChallenge = useMemo(
    () => (athletes.length > 0 ? computeYearlyChallenge(athletes.slice(0, 2), yearlyYear, now, yearlyGoal) : null),
    [athletes, yearlyYear, now, yearlyGoal],
  );

  const scoreboard = useMemo(
    () => (athleteA && athleteB ? computeWeeklyScoreboard(athleteA, athleteB, now) : null),
    [athleteA, athleteB, now],
  );
  const dailyRows = useMemo(
    () => (athleteA && athleteB ? buildDailyDuelRows(athleteA, athleteB) : []),
    [athleteA, athleteB],
  );
  const recoveryRows = useMemo(
    () => (athleteA && athleteB ? buildRecoveryDuelRows(athleteA, athleteB) : []),
    [athleteA, athleteB],
  );

  const combinedActivities = useMemo(() => {
    const items: { athlete: GarminAthlete; accent: 'sky' | 'rose'; activity: GarminActivity }[] = [];
    athletes.slice(0, 2).forEach((athlete, idx) => {
      const accent: 'sky' | 'rose' = idx === 0 ? 'sky' : 'rose';
      for (const activity of athlete.activities) {
        items.push({ athlete, accent, activity });
      }
    });
    return items.sort((x, y) => Date.parse(y.activity.startTime) - Date.parse(x.activity.startTime));
  }, [athletes]);

  const filteredActivities = useMemo(() => {
    if (activityFilter === 'all') return combinedActivities;
    return combinedActivities.filter((item) => item.athlete.id === activityFilter);
  }, [combinedActivities, activityFilter]);

  const openNameEditor = () => {
    const initial: Record<string, string> = {};
    for (const a of athletes) {
      initial[a.id] = displayName(a);
    }
    setDraftNames(initial);
    setEditingNames(true);
  };

  const saveNames = () => {
    const next: Record<string, string> = { ...customNames };
    for (const a of athletes) {
      const val = draftNames[a.id]?.trim();
      if (val) next[a.id] = val;
      else delete next[a.id];
    }
    setCustomNames(next);
    try {
      window.localStorage.setItem(NAMES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // negeer storage-fout
    }
    setEditingNames(false);
  };

  const nameA = athleteA ? displayName(athleteA) : '';
  const nameB = athleteB ? displayName(athleteB) : '';

  const visibleActivities = showAllActivities ? filteredActivities : filteredActivities.slice(0, 10);

  // Bereken 7-dagen trendgrafiek
  const trendDays = athleteA?.daily7d ?? [];
  const trendTabMeta = TREND_TABS.find((t) => t.key === trendMetric) ?? TREND_TABS[0];
  const trendMax = useMemo(() => {
    let m = trendMetric === 'sleepScore' || trendMetric === 'bodyBatteryMax' ? 100 : 1;
    for (const a of athletes.slice(0, 2)) {
      for (const pt of a.daily7d) {
        const v = pt[trendMetric];
        if (v !== null && v > m) m = v;
      }
    }
    return m;
  }, [athletes, trendMetric]);

  const trendRecordedDays = useMemo(() => {
    if (!athleteA) return 0;
    return athleteA.daily7d.filter((d) => d[trendMetric] !== null).length;
  }, [athleteA, trendMetric]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-[780px] mx-auto px-4 py-5 space-y-4">
        {/* Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 shrink-0"
              aria-label="Terug naar startpagina"
            >
              ←
            </Link>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-gray-900 truncate">⌚ Garmin</h1>
              <p className="text-xs text-gray-500 truncate">
                {isDuel
                  ? `${nameA} vs ${nameB} · head-to-head`
                  : athleteA
                    ? `${nameA} · klaar voor 2e sporter`
                    : 'Garmin Connect overzicht'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {athletes.length > 0 && (
              <Button variant="secondary" size="sm" onClick={openNameEditor}>
                ✏️ Namen
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={refetch} loading={refreshing}>
              ↻ Vernieuwen
            </Button>
          </div>
        </header>

        {/* Inline naam-editor */}
        {editingNames && athletes.length > 0 && (
          <Card className="border-sky-200 bg-sky-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">Weergavenamen aanpassen</h2>
              <button
                type="button"
                onClick={() => setEditingNames(false)}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                Sluiten
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {athletes.slice(0, 2).map((a, idx) => (
                <label key={a.id} className="block space-y-1">
                  <span className="text-xs font-medium text-gray-600">
                    Sporter {idx + 1} ({a.accountLabel})
                  </span>
                  <input
                    type="text"
                    value={draftNames[a.id] ?? ''}
                    onChange={(e) => setDraftNames((prev) => ({ ...prev, [a.id]: e.target.value }))}
                    placeholder={a.defaultName}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingNames(false)}>
                Annuleren
              </Button>
              <Button size="sm" onClick={saveNames}>
                Opslaan
              </Button>
            </div>
          </Card>
        )}

        {/* Loading / Error / Empty states */}
        {loading ? (
          <Card className="py-12 flex flex-col items-center gap-3">
            <Spinner size="lg" />
            <p className="text-sm text-gray-500">Garmin Connect-gegevens ophalen uit Home Assistant…</p>
          </Card>
        ) : error && athletes.length === 0 ? (
          <Card className="border-red-200 bg-red-50 space-y-2">
            <p className="text-sm font-semibold text-red-800">Kan Garmin-gegevens niet laden</p>
            <p className="text-xs text-red-700">{error}</p>
            <Button variant="secondary" size="sm" onClick={refetch}>
              Opnieuw proberen
            </Button>
          </Card>
        ) : athletes.length === 0 ? (
          <Card className="border-sky-200 bg-sky-50 space-y-2">
            <h2 className="text-base font-semibold text-sky-900">Nog geen Garmin Connect-account gekoppeld</h2>
            <p className="text-sm text-sky-800">
              Ga in Home Assistant naar <strong>Instellingen → Apparaten &amp; diensten → Integratie toevoegen → Garmin Connect</strong> en meld je aan. Vernieuw daarna deze pagina.
            </p>
          </Card>
        ) : (
          <>
            {error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Laatste verversing mislukte ({error}) — toont eerder geladen gegevens.
              </div>
            )}

            {/* Sporter-status balk */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {athleteA && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 text-sky-800 font-medium">
                    <span className="w-2 h-2 rounded-full bg-sky-500" />
                    {nameA}
                    <span className="text-sky-600/80 font-normal">· {formatRelativeSync(athleteA.lastSynced)}</span>
                  </span>
                )}
                {athleteB && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 text-rose-800 font-medium">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    {nameB}
                    <span className="text-rose-600/80 font-normal">· {formatRelativeSync(athleteB.lastSynced)}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Banner zolang er nog maar 1 account is */}
            {!isDuel && (
              <Card className="border-sky-200 bg-gradient-to-r from-sky-50 to-cyan-50">
                <div className="flex items-start gap-3">
                  <span className="text-xl shrink-0">🤝</span>
                  <div className="space-y-1 text-xs text-sky-900">
                    <p className="font-semibold text-sm">Klaar om het duel te starten met je vriendin</p>
                    <p className="text-sky-800 leading-relaxed">
                      Voeg haar Garmin-account later toe in Home Assistant via{' '}
                      <strong>Instellingen → Apparaten &amp; diensten → Garmin Connect → + Hub toevoegen</strong>.
                      Zodra haar account gekoppeld is, schakelt deze app automatisch over naar het{' '}
                      <strong>🏆 7-dagen scorebord</strong> en <strong>head-to-head duel</strong>.
                    </p>
                  </div>
                </div>
              </Card>
            )}

            {/* 0. JAARDOEL: 1.000 ACTIVITEITEN SAMEN */}
            {yearlyChallenge && (
              <YearlyChallengeCard
                summary={yearlyChallenge}
                athletes={athletes.slice(0, 2)}
                displayName={displayName}
                persisted={data?.yearlyChallenge?.persisted ?? false}
              />
            )}

            {/* 1. 7-DAGEN SCOREBORD (enkel bij 2 sporters) */}
            {isDuel && scoreboard && (
              <Card className="border-amber-200 bg-gradient-to-br from-amber-50/60 via-white to-sky-50/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">🏆 7-dagen scorebord</h2>
                    <p className="text-xs text-gray-500">Wie wint deze week op 6 categorieën?</p>
                  </div>
                  {scoreboard.leader && (
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        scoreboard.leader === 'a'
                          ? 'bg-sky-100 text-sky-800'
                          : scoreboard.leader === 'b'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {scoreboard.leader === 'a'
                        ? `${nameA} leidt deze week!`
                        : scoreboard.leader === 'b'
                          ? `${nameB} leidt deze week!`
                          : 'Gelijkspel deze week!'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 items-center rounded-xl bg-white border border-gray-200 py-3 px-4 text-center">
                  <div>
                    <p className="text-xs font-semibold text-sky-700 truncate">{nameA}</p>
                    <p className="text-3xl font-extrabold text-sky-600 tabular-nums">{scoreboard.scoreA}</p>
                  </div>
                  <div className="text-xs text-gray-400 font-medium">
                    <span className="text-lg font-bold text-gray-300">–</span>
                    {scoreboard.ties > 0 && <p className="mt-0.5">{scoreboard.ties}× gelijk</p>}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-rose-700 truncate">{nameB}</p>
                    <p className="text-3xl font-extrabold text-rose-600 tabular-nums">{scoreboard.scoreB}</p>
                  </div>
                </div>

                <div className="divide-y divide-gray-100">
                  {scoreboard.rows.map((r) => (
                    <div key={r.key} className="py-2 flex items-center justify-between text-xs gap-2">
                      <span className={`font-semibold tabular-nums w-24 ${r.winner === 'a' ? 'text-sky-700' : 'text-gray-600'}`}>
                        {r.winner === 'a' ? '🏆 ' : ''}
                        {r.formattedA}
                      </span>
                      <span className="text-gray-500 text-center flex-1">
                        {r.icon} {r.label}
                      </span>
                      <span className={`font-semibold tabular-nums w-24 text-right ${r.winner === 'b' ? 'text-rose-700' : 'text-gray-600'}`}>
                        {r.formattedB}
                        {r.winner === 'b' ? ' 🏆' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* 2. DAGELIJKS DUEL / DAGELIJKS OVERZICHT */}
            {isDuel && athleteA && athleteB ? (
              <Card className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-gray-900">👟 Dagelijks duel</h2>
                  <p className="text-xs text-gray-500">Vandaag zij-aan-zij</p>
                </div>

                {/* Stappendoel-voortgang naast elkaar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { athlete: athleteA, name: nameA, bar: 'bg-sky-500', bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800' },
                    { athlete: athleteB, name: nameB, bar: 'bg-rose-500', bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800' },
                  ].map(({ athlete, name, bar, bg, text }) => {
                    const pct = pctOf(athlete.daily.steps, athlete.daily.stepGoal);
                    return (
                      <div key={athlete.id} className={`rounded-xl border p-3 space-y-1.5 ${bg}`}>
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-semibold ${text}`}>{name}</span>
                          <span className="text-gray-600 tabular-nums">
                            {pct !== null ? `${pct}% van doel` : 'Geen doel'}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-2xl font-extrabold text-gray-900 tabular-nums">
                            {formatInt(athlete.daily.steps)}
                          </span>
                          <span className="text-xs text-gray-500 tabular-nums">
                            doel {formatInt(athlete.daily.stepGoal)}
                          </span>
                        </div>
                        <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  {dailyRows.map((row) => (
                    <DuelBarRow key={row.key} row={row} nameA={nameA} nameB={nameB} />
                  ))}
                </div>
              </Card>
            ) : athleteA ? (
              <Card className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">👟 Dagelijks overzicht</h2>
                    <p className="text-xs text-gray-500">Vandaag en 7-dagen gemiddelde</p>
                  </div>
                  {pctOf(athleteA.daily.steps, athleteA.daily.stepGoal) !== null && (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 tabular-nums">
                      {pctOf(athleteA.daily.steps, athleteA.daily.stepGoal)}% van stappendoel
                    </span>
                  )}
                </div>

                {/* Stappen hero */}
                <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-3.5 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-sky-800">Stappen vandaag</p>
                      <p className="text-3xl font-extrabold text-gray-900 tabular-nums">
                        {formatInt(athleteA.daily.steps)}
                      </p>
                    </div>
                    <div className="text-right text-xs text-gray-600 space-y-0.5 tabular-nums">
                      <p>Doel: {formatInt(athleteA.daily.stepGoal)}</p>
                      <p>Gisteren: {formatInt(athleteA.daily.yesterdaySteps)}</p>
                      <p>7d gem.: {formatInt(athleteA.daily.weeklyStepAvg)}/dag</p>
                    </div>
                  </div>
                  <div className="h-2.5 bg-white rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all"
                      style={{ width: `${Math.min(100, pctOf(athleteA.daily.steps, athleteA.daily.stepGoal) ?? 0)}%` }}
                    />
                  </div>
                </div>

                {/* Overige dag-statistieken */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-gray-200 p-3">
                    <p className="text-[11px] text-gray-500">📍 Afstand</p>
                    <p className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">
                      {formatKm(athleteA.daily.distanceMeters, 2)}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      7d gem. {formatKm(athleteA.daily.weeklyDistanceMetersAvg, 1)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-200 p-3">
                    <p className="text-[11px] text-gray-500">🔥 Actieve kcal</p>
                    <p className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">
                      {formatInt(athleteA.daily.activeCalories)}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Totaal {formatInt(athleteA.daily.totalCalories)} kcal
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-200 p-3">
                    <p className="text-[11px] text-gray-500">⚡ Intensiteit</p>
                    <p className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">
                      {athleteA.daily.intensityMinutes !== null ? `${formatInt(athleteA.daily.intensityMinutes)} min` : '–'}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Weekdoel {athleteA.daily.intensityGoal !== null ? `${formatInt(athleteA.daily.intensityGoal)} min` : '–'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-200 p-3">
                    <p className="text-[11px] text-gray-500">🪜 Trappen</p>
                    <p className="text-lg font-bold text-gray-900 tabular-nums mt-0.5">
                      {formatInt(athleteA.daily.floorsAscended)}
                    </p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Doel {formatInt(athleteA.daily.floorsGoal)}
                    </p>
                  </div>
                </div>
              </Card>
            ) : null}

            {/* 3. SLAAP & HERSTEL */}
            {isDuel && athleteA && athleteB ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <RecoveryCardCompact athlete={athleteA} name={nameA} accent="sky" />
                  <RecoveryCardCompact athlete={athleteB} name={nameB} accent="rose" />
                </div>
                <Card className="space-y-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">😴 Slaap, herstel &amp; conditie</h2>
                    <p className="text-xs text-gray-500">Wie is het best uitgerust vandaag?</p>
                  </div>
                  <div>
                    {recoveryRows.map((row) => (
                      <DuelBarRow key={row.key} row={row} nameA={nameA} nameB={nameB} />
                    ))}
                  </div>
                </Card>
              </div>
            ) : athleteA ? (
              <Card className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-gray-900">😴 Slaap, herstel &amp; conditie</h2>
                  <p className="text-xs text-gray-500">Nachtrust, Body Battery, hartslag en vorm</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Slaap blok */}
                  <div className="rounded-xl border border-gray-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-700">🛏️ Slaap vannacht</span>
                      {athleteA.recovery.sleepScore !== null && (
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${sleepScoreTone(athleteA.recovery.sleepScore)}`}>
                          {Math.round(athleteA.recovery.sleepScore)}/100
                          {athleteA.recovery.sleepQualifier
                            ? ` · ${SLEEP_QUALIFIER_NL[athleteA.recovery.sleepQualifier.toLowerCase()] ?? athleteA.recovery.sleepQualifier}`
                            : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-extrabold text-gray-900 tabular-nums">
                        {formatDurationMinutes(athleteA.recovery.sleepTotalMinutes)}
                      </span>
                      <span className="text-xs text-gray-500">
                        {athleteA.recovery.sleepNeedMinutes !== null
                          ? `Behoefte ${formatDurationMinutes(athleteA.recovery.sleepNeedMinutes)}`
                          : ''}
                      </span>
                    </div>
                    {(formatClockTime(athleteA.recovery.bedtime) || formatClockTime(athleteA.recovery.wakeTime)) && (
                      <p className="text-xs text-gray-500">
                        Bedtijd {formatClockTime(athleteA.recovery.bedtime) ?? '–'} → Wakker{' '}
                        {formatClockTime(athleteA.recovery.wakeTime) ?? '–'}
                      </p>
                    )}
                    <SleepStagesBar athlete={athleteA} />
                  </div>

                  {/* Body Battery & stress */}
                  <div className="rounded-xl border border-gray-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-700">🔋 Body Battery</span>
                      <span className="text-xl font-extrabold text-gray-900 tabular-nums">
                        {athleteA.recovery.bodyBattery !== null ? `${Math.round(athleteA.recovery.bodyBattery)}%` : '–'}
                      </span>
                    </div>
                    <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bodyBatteryColor(athleteA.recovery.bodyBattery)}`}
                        style={{ width: `${Math.min(100, Math.max(0, athleteA.recovery.bodyBattery ?? 0))}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-gray-500 tabular-nums">
                      <span>
                        +{athleteA.recovery.bodyBatteryCharged ?? '–'} opgeladen · -{athleteA.recovery.bodyBatteryDrained ?? '–'} verbruikt
                      </span>
                      <span>
                        {athleteA.recovery.bodyBatteryLowest ?? '–'}–{athleteA.recovery.bodyBatteryHighest ?? '–'}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-gray-100 grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-[11px] text-gray-500">🧘 Stress</p>
                        <p className="text-sm font-bold text-gray-900 tabular-nums">
                          {athleteA.recovery.stressAvg !== null ? Math.round(athleteA.recovery.stressAvg) : '–'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-gray-500">❤️ Rust-HF</p>
                        <p className="text-sm font-bold text-gray-900 tabular-nums">
                          {athleteA.recovery.restingHr !== null ? `${Math.round(athleteA.recovery.restingHr)}` : '–'}
                          <span className="text-[10px] font-normal text-gray-400"> bpm</span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-gray-500">💓 HRV</p>
                        <p className="text-sm font-bold text-gray-900 truncate">
                          {athleteA.recovery.hrvLastNight !== null
                            ? `${Math.round(athleteA.recovery.hrvLastNight)} ms`
                            : translateHrvStatus(athleteA.recovery.hrvStatus)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Conditie strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-2.5">
                    <p className="text-[11px] text-gray-500">🎯 Readiness</p>
                    <p className="text-base font-bold text-gray-900 tabular-nums">
                      {athleteA.fitness.trainingReadiness !== null ? `${Math.round(athleteA.fitness.trainingReadiness)}%` : '–'}
                    </p>
                    <p className="text-[11px] text-gray-400 truncate">
                      {translateTrainingStatus(athleteA.fitness.trainingStatus)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-2.5">
                    <p className="text-[11px] text-gray-500">🫁 VO2 max</p>
                    <p className="text-base font-bold text-gray-900 tabular-nums">
                      {athleteA.fitness.vo2Max !== null
                        ? athleteA.fitness.vo2Max.toLocaleString('nl-BE', { maximumFractionDigits: 1 })
                        : '–'}
                    </p>
                    <p className="text-[11px] text-gray-400">
                      7d rust-HF: {athleteA.recovery.restingHr7dAvg !== null ? `${Math.round(athleteA.recovery.restingHr7dAvg)} bpm` : '–'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-2.5">
                    <p className="text-[11px] text-gray-500">⏳ Fitnessleeftijd</p>
                    <p className="text-base font-bold text-gray-900 tabular-nums">
                      {athleteA.fitness.fitnessAge !== null
                        ? `${athleteA.fitness.fitnessAge.toLocaleString('nl-BE', { maximumFractionDigits: 1 })} jr`
                        : '–'}
                    </p>
                    <p className="text-[11px] text-gray-400">
                      {athleteA.fitness.chronologicalAge !== null
                        ? `Echt: ${Math.round(athleteA.fitness.chronologicalAge)} jr`
                        : athleteA.recovery.spo2Avg !== null
                          ? `SpO2 ${Math.round(athleteA.recovery.spo2Avg)}%`
                          : 'Garmin schatting'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-2.5">
                    <p className="text-[11px] text-gray-500">🏅 Badges &amp; niveau</p>
                    <p className="text-base font-bold text-gray-900 tabular-nums">
                      {athleteA.fitness.badges !== null ? `${formatInt(athleteA.fitness.badges)} badges` : '–'}
                    </p>
                    <p className="text-[11px] text-gray-400">
                      {athleteA.fitness.userLevel !== null ? `Level ${Math.round(athleteA.fitness.userLevel)}` : 'Garmin Connect'}
                    </p>
                  </div>
                </div>
              </Card>
            ) : null}

            {/* 4. SPORTACTIVITEITEN & TRAININGSDOEL */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-gray-900">🏃 Sportactiviteiten &amp; doelen</h2>
                  <p className="text-xs text-gray-500">Trainingsschema, weektotalen en recente workouts</p>
                </div>

                {isDuel && athleteA && athleteB && (
                  <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs">
                    {[
                      { id: 'all', label: 'Alle' },
                      { id: athleteA.id, label: nameA },
                      { id: athleteB.id, label: nameB },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setActivityFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          activityFilter === opt.id
                            ? 'bg-white text-gray-900 shadow-xs'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Trainingsdoel + 7-dagen weektotaal per sporter */}
              <div className={`grid grid-cols-1 ${isDuel ? 'sm:grid-cols-2' : ''} gap-3`}>
                {athletes.slice(0, 2).map((athlete, idx) => {
                  const name = displayName(athlete);
                  const weekly = computeWeeklyActivityStats(athlete.activities, now);
                  const goal = athlete.fitness.goalEvent;
                  const accentBorder = idx === 0 ? 'border-sky-200 bg-sky-50/40' : 'border-rose-200 bg-rose-50/40';
                  const accentTag = idx === 0 ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-800';

                  return (
                    <div key={athlete.id} className={`rounded-xl border p-3.5 space-y-2.5 ${accentBorder}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${accentTag}`}>{name}</span>
                        <span className="text-xs text-gray-600 tabular-nums">
                          Laatste 7d: <strong>{weekly.workoutCount}×</strong> ·{' '}
                          <strong>{weekly.totalDistanceKm.toLocaleString('nl-BE', { maximumFractionDigits: 1 })} km</strong> ·{' '}
                          {formatDurationMinutes(weekly.totalDurationMinutes)}
                        </span>
                      </div>

                      {goal && (
                        <div className="rounded-lg bg-white border border-gray-200/80 px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-gray-900 truncate">🎯 {goal.name}</p>
                            <p className="text-[11px] text-gray-500">
                              {[
                                goal.targetDistanceKm ? `${goal.targetDistanceKm.toLocaleString('nl-BE')} km` : null,
                                formatEventDate(goal.date),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                          {goal.daysUntil !== null && (
                            <span className="shrink-0 text-xs font-bold px-2 py-1 rounded-lg bg-cyan-100 text-cyan-900 tabular-nums">
                              nog {Math.round(goal.daysUntil)}d
                            </span>
                          )}
                        </div>
                      )}

                      {(athlete.fitness.todayWorkout || athlete.fitness.nextWorkout) && (
                        <div className="flex flex-wrap gap-2 text-xs text-gray-700">
                          {athlete.fitness.todayWorkout && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-white/90 border border-gray-200 px-2 py-1">
                              📅 Vandaag: <strong>{athlete.fitness.todayWorkout}</strong>
                            </span>
                          )}
                          {athlete.fitness.nextWorkout &&
                            athlete.fitness.nextWorkout !== athlete.fitness.todayWorkout && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-white/70 border border-gray-200 px-2 py-1 text-gray-500">
                                Volgende: {athlete.fitness.nextWorkout}
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Recente activiteiten lijst */}
              {visibleActivities.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">Nog geen recente sportactiviteiten gevonden.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {visibleActivities.map(({ athlete, accent, activity }) => {
                    const meta = activityTypeMeta(activity.type);
                    const pace = formatPace(activity.distanceMeters, activity.durationSeconds, activity.type);
                    const tagClass =
                      accent === 'sky' ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-800';

                    return (
                      <div key={`${athlete.id}-${activity.id}`} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="text-lg shrink-0 mt-0.5">{meta.icon}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-semibold text-gray-900 truncate">{activity.name}</p>
                              {isDuel && (
                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${tagClass}`}>
                                  {displayName(athlete)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500">
                              {formatActivityDate(activity.startTime)} · {meta.label}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-0.5">
                          <p className="text-xs font-semibold text-gray-900 tabular-nums">
                            {activity.distanceMeters >= 100 ? `${formatKm(activity.distanceMeters, 2)} · ` : ''}
                            {formatDurationSeconds(activity.durationSeconds)}
                          </p>
                          <p className="text-[11px] text-gray-500 tabular-nums">
                            {[
                              pace,
                              activity.averageHr !== null ? `❤️ ${Math.round(activity.averageHr)}` : null,
                              activity.calories !== null ? `${formatInt(activity.calories)} kcal` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredActivities.length > 10 && (
                <div className="text-center pt-1">
                  <Button variant="ghost" size="sm" onClick={() => setShowAllActivities((s) => !s)}>
                    {showAllActivities
                      ? 'Minder tonen'
                      : `Alle ${filteredActivities.length} activiteiten tonen`}
                  </Button>
                </div>
              )}
            </Card>

            {/* 5. 7-DAGEN TRENDGRAFIEK */}
            {trendDays.length > 0 && (
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">📊 7-dagen trend</h2>
                    <p className="text-xs text-gray-500">Dagelijkse vergelijking uit Home Assistant</p>
                  </div>
                  <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs">
                    {TREND_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setTrendMetric(tab.key)}
                        className={`px-2 py-1 rounded-md font-medium transition-colors ${
                          trendMetric === tab.key
                            ? 'bg-white text-gray-900 shadow-xs'
                            : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-40 pt-5">
                  {trendDays.map((day, idx) => {
                    const valA = athleteA?.daily7d[idx]?.[trendMetric] ?? null;
                    const valB = athleteB?.daily7d[idx]?.[trendMetric] ?? null;
                    const hA = valA !== null ? Math.max(8, Math.round((valA / trendMax) * 100)) : 0;
                    const hB = valB !== null ? Math.max(8, Math.round((valB / trendMax) * 100)) : 0;

                    return (
                      <div key={day.date} className="flex flex-col items-center h-full justify-end gap-1.5">
                        <div className="w-full flex-1 flex items-end justify-center gap-1">
                          <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[26px]">
                            {valA !== null && (
                              <span className="text-[10px] font-medium text-sky-700 tabular-nums mb-0.5">
                                {trendMetric === 'steps' && valA >= 1000
                                  ? `${(valA / 1000).toFixed(1).replace('.', ',')}k`
                                  : Math.round(valA)}
                              </span>
                            )}
                            <div
                              className={`w-full rounded-t-md transition-all ${valA !== null ? 'bg-sky-500' : 'bg-gray-100 h-1'}`}
                              style={valA !== null ? { height: `${hA}%` } : undefined}
                              title={`${nameA} (${day.label}): ${valA !== null ? `${formatInt(valA)}${trendTabMeta.unit}` : 'geen data'}`}
                            />
                          </div>

                          {isDuel && (
                            <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[26px]">
                              {valB !== null && (
                                <span className="text-[10px] font-medium text-rose-700 tabular-nums mb-0.5">
                                  {trendMetric === 'steps' && valB >= 1000
                                    ? `${(valB / 1000).toFixed(1).replace('.', ',')}k`
                                    : Math.round(valB)}
                                </span>
                              )}
                              <div
                                className={`w-full rounded-t-md transition-all ${valB !== null ? 'bg-rose-500' : 'bg-gray-100 h-1'}`}
                                style={valB !== null ? { height: `${hB}%` } : undefined}
                                title={`${nameB} (${day.label}): ${valB !== null ? `${formatInt(valB)}${trendTabMeta.unit}` : 'geen data'}`}
                              />
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] text-gray-500 capitalize whitespace-nowrap">{day.label}</span>
                      </div>
                    );
                  })}
                </div>

                {trendRecordedDays < 4 && (
                  <p className="text-[11px] text-gray-400 text-center">
                    Home Assistant bewaart deze daghistoriek vanaf het moment van koppelen — de grafiek vult zich automatisch dag per dag verder aan.
                  </p>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
