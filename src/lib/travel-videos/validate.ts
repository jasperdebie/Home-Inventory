// Invoervalidatie voor eigen metadata bij een reisfilmpje. Puur, zodat node:test het kan laden.
import { isDateKey } from './shared.ts';

export interface TravelVideoMetaInput {
  title: string | null;
  trip_date: string | null;
  location: string | null;
  description: string | null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function parseOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export function parseTravelVideoMetaInput(body: unknown): Result<TravelVideoMetaInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  let tripDate: string | null = null;
  if (b.trip_date !== null && b.trip_date !== undefined && b.trip_date !== '') {
    if (!isDateKey(b.trip_date)) return fail('Ongeldige reisdatum');
    tripDate = b.trip_date;
  }

  return {
    ok: true,
    value: {
      title: parseOptionalText(b.title, 200),
      trip_date: tripDate,
      location: parseOptionalText(b.location, 160),
      description: parseOptionalText(b.description, 2000),
    },
  };
}
