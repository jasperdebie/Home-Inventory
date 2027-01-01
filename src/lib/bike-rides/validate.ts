// Invoervalidatie en patch-logica voor de API van "Fietsvergoeding". Puur, zodat node:test het kan laden.
import { isDateKey, type BikePerson, type BikeRide } from './shared.ts';

export interface BikeRideInput {
  ride_date: string;
  person: BikePerson;
  distance_km: number;
  rate_eur_per_km: number;
  notes: string | null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

const EDITABLE_FIELDS = ['ride_date', 'person', 'distance_km', 'rate_eur_per_km', 'notes'] as const;

function parseNumber(value: unknown): number {
  const raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
  if (raw === '' || raw === null || raw === undefined) return NaN;
  return Number(raw);
}

export function parseBikeRideInput(body: unknown): Result<BikeRideInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  if (!isDateKey(b.ride_date)) return fail('Ongeldige datum');

  if (b.person !== 'person_1' && b.person !== 'person_2') return fail('Kies wie er gefietst heeft');

  const km = parseNumber(b.distance_km);
  if (!Number.isFinite(km) || km <= 0 || km > 1000) {
    return fail('Aantal kilometer moet een getal tussen 0 en 1000 zijn');
  }

  const rate = parseNumber(b.rate_eur_per_km);
  if (!Number.isFinite(rate) || rate < 0 || rate > 5) {
    return fail('Vergoeding per kilometer moet een bedrag tussen € 0 en € 5 zijn');
  }

  const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 500) : '';

  return {
    ok: true,
    value: {
      ride_date: b.ride_date,
      person: b.person,
      distance_km: Math.round(km * 100) / 100,
      rate_eur_per_km: Math.round(rate * 10000) / 10000,
      notes: notes || null,
    },
  };
}

export function applyBikeRidePatch(current: BikeRide, body: unknown): Result<BikeRideInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  return parseBikeRideInput(merged);
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
