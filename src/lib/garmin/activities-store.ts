import { sql } from '@/lib/db';
import type { GarminActivity } from '@/lib/garmin/shared';

const TIME_ZONE = 'Europe/Brussels';

type DbActivityRow = {
  athlete_id: string;
  activity_id: string;
  activity_year: number;
  name: string;
  activity_type: string;
  start_time: string | Date;
  distance_meters: number;
  duration_seconds: number;
  calories: number | null;
  average_hr: number | null;
  max_hr: number | null;
  elevation_gain: string | number | null;
  steps: number | null;
};

export function brusselsYearOf(iso: string): number | null {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  const yearStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
  }).format(new Date(ts));
  const y = Number(yearStr);
  return Number.isInteger(y) ? y : null;
}

function toDbInt(val: number | null): number | null {
  return val !== null && Number.isFinite(val) ? Math.round(val) : null;
}

/**
 * Synchroniseert recente HA Garmin-activiteiten naar PostgreSQL (idempotent per athlete_id + activity_id)
 * en haalt alle bewaarde activiteiten van het gevraagde kalenderjaar terug op.
 * Valt veilig terug op live HA-data als DATABASE_URL ontbreekt of migratie 041 nog niet gedraaid is.
 */
export async function syncAndLoadYearlyActivities(
  year: number,
  liveByAthlete: Map<string, GarminActivity[]>,
): Promise<{ byAthlete: Map<string, GarminActivity[]>; persisted: boolean }> {
  const fallback = (): { byAthlete: Map<string, GarminActivity[]>; persisted: boolean } => {
    const out = new Map<string, GarminActivity[]>();
    for (const [athleteId, acts] of liveByAthlete.entries()) {
      const unique = new Map<string, GarminActivity>();
      for (const act of acts) {
        if (brusselsYearOf(act.startTime) !== year) continue;
        unique.set(act.id, act);
      }
      out.set(
        athleteId,
        Array.from(unique.values()).sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime)),
      );
    }
    return { byAthlete: out, persisted: false };
  };

  if (!process.env.DATABASE_URL) {
    return fallback();
  }

  try {
    // Upsert alle recente activiteiten (alle jaren, niet enkel het huidige jaar) zodat niets verloren gaat.
    const rowsToUpsert: {
      athlete_id: string;
      activity_id: string;
      activity_year: number;
      name: string;
      activity_type: string;
      start_time: string;
      distance_meters: number;
      duration_seconds: number;
      calories: number | null;
      average_hr: number | null;
      max_hr: number | null;
      elevation_gain: number | null;
      steps: number | null;
    }[] = [];

    for (const [athleteId, acts] of liveByAthlete.entries()) {
      const seen = new Set<string>();
      for (const act of acts) {
        if (!act.id || seen.has(act.id)) continue;
        const actYear = brusselsYearOf(act.startTime);
        if (actYear === null) continue;
        seen.add(act.id);
        rowsToUpsert.push({
          athlete_id: athleteId,
          activity_id: act.id,
          activity_year: actYear,
          name: act.name,
          activity_type: act.type,
          start_time: new Date(Date.parse(act.startTime)).toISOString(),
          distance_meters: Math.max(0, Math.round(act.distanceMeters)),
          duration_seconds: Math.max(0, Math.round(act.durationSeconds)),
          calories: toDbInt(act.calories),
          average_hr: toDbInt(act.averageHr),
          max_hr: toDbInt(act.maxHr),
          elevation_gain: act.elevationGain !== null && Number.isFinite(act.elevationGain) ? act.elevationGain : null,
          steps: toDbInt(act.steps),
        });
      }
    }

    for (const r of rowsToUpsert) {
      await sql`
        INSERT INTO garmin_activities (
          athlete_id, activity_id, activity_year, name, activity_type,
          start_time, distance_meters, duration_seconds,
          calories, average_hr, max_hr, elevation_gain, steps, synced_at
        )
        VALUES (
          ${r.athlete_id}, ${r.activity_id}, ${r.activity_year}, ${r.name}, ${r.activity_type},
          ${r.start_time}::timestamptz, ${r.distance_meters}, ${r.duration_seconds},
          ${r.calories}, ${r.average_hr}, ${r.max_hr}, ${r.elevation_gain}, ${r.steps}, NOW()
        )
        ON CONFLICT (athlete_id, activity_id) DO UPDATE SET
          name             = EXCLUDED.name,
          activity_type    = EXCLUDED.activity_type,
          start_time       = EXCLUDED.start_time,
          distance_meters  = GREATEST(garmin_activities.distance_meters, EXCLUDED.distance_meters),
          duration_seconds = GREATEST(garmin_activities.duration_seconds, EXCLUDED.duration_seconds),
          calories         = COALESCE(EXCLUDED.calories, garmin_activities.calories),
          average_hr       = COALESCE(EXCLUDED.average_hr, garmin_activities.average_hr),
          max_hr           = COALESCE(EXCLUDED.max_hr, garmin_activities.max_hr),
          elevation_gain   = COALESCE(EXCLUDED.elevation_gain, garmin_activities.elevation_gain),
          steps            = COALESCE(EXCLUDED.steps, garmin_activities.steps),
          synced_at        = NOW()
      `;
    }

    const dbRows = await sql<DbActivityRow[]>`
      SELECT
        athlete_id, activity_id, activity_year, name, activity_type,
        start_time, distance_meters, duration_seconds,
        calories, average_hr, max_hr, elevation_gain, steps
      FROM garmin_activities
      WHERE activity_year = ${year}
      ORDER BY start_time DESC
    `;

    const out = new Map<string, GarminActivity[]>();
    for (const athleteId of liveByAthlete.keys()) {
      out.set(athleteId, []);
    }

    for (const row of dbRows) {
      const startIso = row.start_time instanceof Date ? row.start_time.toISOString() : String(row.start_time);
      const list = out.get(row.athlete_id) ?? [];
      list.push({
        id: row.activity_id,
        name: row.name,
        type: row.activity_type,
        startTime: startIso,
        distanceMeters: Number(row.distance_meters) || 0,
        durationSeconds: Number(row.duration_seconds) || 0,
        calories: row.calories !== null ? Number(row.calories) : null,
        averageHr: row.average_hr !== null ? Number(row.average_hr) : null,
        maxHr: row.max_hr !== null ? Number(row.max_hr) : null,
        elevationGain: row.elevation_gain !== null ? Number(row.elevation_gain) : null,
        steps: row.steps !== null ? Number(row.steps) : null,
      });
      out.set(row.athlete_id, list);
    }

    return { byAthlete: out, persisted: true };
  } catch (err) {
    console.warn('Garmin activiteiten DB-sync overgeslagen (fallback naar live HA):', err instanceof Error ? err.message : err);
    return fallback();
  }
}
