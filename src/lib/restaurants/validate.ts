// Invoervalidatie en patch-logica voor de API van "Restaurants". Puur, zodat node:test het kan laden.
import {
  formatCuisines,
  isDateKey,
  isValidRestaurantPhotoUrl,
  MAX_DISHES_PER_VISIT,
  parseCuisines,
  type EatenBy,
  type PriceRange,
  type Restaurant,
  type RestaurantDish,
  type RestaurantStatus,
  type RestaurantVisit,
} from './shared.ts';

export interface RestaurantInput {
  name: string;
  status: RestaurantStatus;
  city: string | null;
  cuisine: string | null;
  price_range: PriceRange | null;
  website: string | null;
  notes: string | null;
  score_person_1: number | null;
  score_person_2: number | null;
  latitude: number | null;
  longitude: number | null;
}

export interface VisitInput {
  visit_date: string;
  notes: string | null;
  dishes: RestaurantDish[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

const EDITABLE_RESTAURANT_FIELDS = [
  'name',
  'status',
  'city',
  'cuisine',
  'price_range',
  'website',
  'notes',
  'score_person_1',
  'score_person_2',
  'latitude',
  'longitude',
] as const;

function parseOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function parseWebsite(value: unknown): Result<string | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (typeof value !== 'string') return fail('Ongeldige website');
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fail('Website moet starten met http:// of https://');
    }
    return { ok: true, value: parsed.toString().slice(0, 500) };
  } catch {
    return fail('Ongeldige website-link');
  }
}

function parsePriceRange(value: unknown): Result<PriceRange | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 4) {
    return fail('Prijsklasse moet tussen 1 (€) en 4 (€€€€) liggen');
  }
  return { ok: true, value: n as PriceRange };
}

function parseScore(value: unknown, label: string): Result<number | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 10) {
    return fail(`${label} moet tussen 0 en 10 liggen`);
  }
  return { ok: true, value: Math.round(n * 10) / 10 };
}

function parseStatus(value: unknown): Result<RestaurantStatus> {
  if (value === undefined || value === null || value === '') return { ok: true, value: 'wishlist' };
  if (value === 'wishlist' || value === 'visited') return { ok: true, value };
  return fail('Ongeldige status');
}

function parseCuisineField(value: unknown): string | null {
  if (Array.isArray(value)) {
    const items = value.filter((v): v is string => typeof v === 'string');
    const joined = formatCuisines(items);
    return joined ? joined.slice(0, 250) : null;
  }
  if (typeof value === 'string') {
    const joined = formatCuisines(parseCuisines(value));
    return joined ? joined.slice(0, 250) : null;
  }
  return null;
}

function parseCoord(value: unknown, min: number, max: number, label: string): Result<number | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return fail(`Ongeldige ${label}`);
  return { ok: true, value: n };
}

export function parseRestaurantInput(body: unknown): Result<RestaurantInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) return fail('Naam van het restaurant is verplicht');
  if (name.length > 200) return fail('Naam is te lang (max. 200 tekens)');

  const status = parseStatus(b.status);
  if (!status.ok) return status;

  const priceRange = parsePriceRange(b.price_range);
  if (!priceRange.ok) return priceRange;

  const website = parseWebsite(b.website);
  if (!website.ok) return website;

  const score1 = parseScore(b.score_person_1, 'Score 1');
  if (!score1.ok) return score1;

  const score2 = parseScore(b.score_person_2, 'Score 2');
  if (!score2.ok) return score2;

  const lat = parseCoord(b.latitude, -90, 90, 'breedtegraad');
  if (!lat.ok) return lat;
  const lon = parseCoord(b.longitude, -180, 180, 'lengtegraad');
  if (!lon.ok) return lon;

  return {
    ok: true,
    value: {
      name,
      status: status.value,
      city: parseOptionalText(b.city, 120),
      cuisine: parseCuisineField(b.cuisine),
      price_range: priceRange.value,
      website: website.value,
      notes: parseOptionalText(b.notes, 2000),
      score_person_1: score1.value,
      score_person_2: score2.value,
      latitude: lat.value,
      longitude: lon.value,
    },
  };
}

export function applyRestaurantPatch(current: Restaurant, body: unknown): Result<RestaurantInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_RESTAURANT_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  return parseRestaurantInput(merged);
}

function parseEatenBy(value: unknown): Result<EatenBy | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (value === 'person_1' || value === 'person_2' || value === 'shared') {
    return { ok: true, value };
  }
  return fail('Ongeldige waarde voor wie het gerecht at');
}

function parseDishPrice(value: unknown): Result<number | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 9999.99) {
    return fail('Prijs van een gerecht moet tussen €0 en €9999,99 liggen');
  }
  return { ok: true, value: Math.round(n * 100) / 100 };
}

function parseDishes(value: unknown): Result<RestaurantDish[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail('Ongeldige gerechtenlijst');
  if (value.length > MAX_DISHES_PER_VISIT) {
    return fail(`Maximaal ${MAX_DISHES_PER_VISIT} gerechten per bezoek`);
  }

  const dishes: RestaurantDish[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) return fail('Ongeldig gerecht');
    const d = item as Record<string, unknown>;
    const name = typeof d.name === 'string' ? d.name.trim() : '';
    if (!name) return fail('Naam van elk gerecht is verplicht');
    if (name.length > 200) return fail('Gerechtnaam is te lang (max. 200 tekens)');

    const eatenBy = parseEatenBy(d.eaten_by);
    if (!eatenBy.ok) return eatenBy;

    const priceEur = parseDishPrice(d.price_eur);
    if (!priceEur.ok) return priceEur;

    let photoUrl: string | null = null;
    if (d.photo_url !== null && d.photo_url !== undefined && d.photo_url !== '') {
      if (!isValidRestaurantPhotoUrl(d.photo_url)) {
        return fail('Ongeldige foto-URL');
      }
      photoUrl = d.photo_url;
    }

    dishes.push({
      name,
      eaten_by: eatenBy.value,
      photo_url: photoUrl,
      notes: parseOptionalText(d.notes, 500),
      price_eur: priceEur.value,
    });
  }
  return { ok: true, value: dishes };
}

export function parseVisitInput(body: unknown): Result<VisitInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  if (!isDateKey(b.visit_date)) return fail('Ongeldige bezoekdatum');
  const dishes = parseDishes(b.dishes);
  if (!dishes.ok) return dishes;

  return {
    ok: true,
    value: {
      visit_date: b.visit_date,
      notes: parseOptionalText(b.notes, 2000),
      dishes: dishes.value,
    },
  };
}

export function applyVisitPatch(
  current: RestaurantVisit,
  body: unknown,
): Result<{ input: VisitInput; removedPhotoUrls: string[] }> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = {
    visit_date: 'visit_date' in b ? b.visit_date : current.visit_date,
    notes: 'notes' in b ? b.notes : current.notes,
    dishes: 'dishes' in b ? b.dishes : current.dishes,
  };
  const parsed = parseVisitInput(merged);
  if (!parsed.ok) return parsed;

  const kept = new Set(parsed.value.dishes.map((d) => d.photo_url).filter((u): u is string => typeof u === 'string'));
  const removedPhotoUrls = current.dishes
    .map((d) => d.photo_url)
    .filter((u): u is string => typeof u === 'string' && !kept.has(u));

  return { ok: true, value: { input: parsed.value, removedPhotoUrls } };
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
