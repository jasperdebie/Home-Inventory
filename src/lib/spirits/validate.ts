import {
  SPIRIT_DRIVE_FILE_PATTERN,
  SPIRIT_DRIVE_URL_PREFIX,
  type Spirit,
  type SpiritCategory,
  type SpiritFillLevel,
  type SpiritInput,
  type SpiritStatus,
} from './shared.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const VALID_CATEGORIES = new Set<SpiritCategory>(['whisky', 'rum']);
const VALID_STATUSES = new Set<SpiritStatus>(['in_stock', 'tasted', 'wishlist']);
const VALID_FILL_LEVELS = new Set<SpiritFillLevel>(['unopened', 'full', 'half', 'low']);

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

function cleanOptionalText(raw: unknown, maxLen: number): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function parseOptionalNumber(
  raw: unknown,
  label: string,
  min: number,
  max: number,
  integerOnly = false,
): ParseResult<number | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  const normalized = typeof raw === 'string' ? raw.trim().replace(',', '.') : raw;
  const n = Number(normalized);
  if (!Number.isFinite(n)) return { ok: false, error: `${label} moet een geldig getal zijn` };
  if (integerOnly && !Number.isInteger(n)) return { ok: false, error: `${label} moet een geheel getal zijn` };
  if (n < min || n > max) return { ok: false, error: `${label} moet tussen ${min} en ${max} liggen` };
  return { ok: true, value: Math.round(n * 100) / 100 };
}

function parseOptionalDate(raw: unknown, label: string): ParseResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, error: `${label} is ongeldig` };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!DATE_PATTERN.test(trimmed)) return { ok: false, error: `${label} moet formaat JJJJ-MM-DD hebben` };
  return { ok: true, value: trimmed };
}

function parsePhotoUrl(raw: unknown): ParseResult<string | null> {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, error: 'Foto-URL is ongeldig' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (
    !trimmed.startsWith(SPIRIT_DRIVE_URL_PREFIX) ||
    !SPIRIT_DRIVE_FILE_PATTERN.test(trimmed.slice(SPIRIT_DRIVE_URL_PREFIX.length))
  ) {
    return { ok: false, error: 'Foto-URL is niet geldig' };
  }
  return { ok: true, value: trimmed };
}

export function parseSpiritInput(raw: unknown): ParseResult<SpiritInput> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Ongeldige invoer' };
  }
  const rec = raw as Record<string, unknown>;

  const name = cleanOptionalText(rec.name, 160);
  if (!name) return { ok: false, error: 'Naam is verplicht' };

  const category = rec.category as SpiritCategory;
  if (!VALID_CATEGORIES.has(category)) {
    return { ok: false, error: 'Kies Whisky of Rum' };
  }

  const status = (rec.status ?? 'in_stock') as SpiritStatus;
  if (!VALID_STATUSES.has(status)) {
    return { ok: false, error: 'Ongeldige status' };
  }

  let fillLevel: SpiritFillLevel | null = null;
  if (status === 'in_stock' && rec.fill_level !== null && rec.fill_level !== undefined && rec.fill_level !== '') {
    if (!VALID_FILL_LEVELS.has(rec.fill_level as SpiritFillLevel)) {
      return { ok: false, error: 'Ongeldig vulniveau' };
    }
    fillLevel = rec.fill_level as SpiritFillLevel;
  }

  const ageRes = parseOptionalNumber(rec.age_years, 'Leeftijd', 0, 120, true);
  if (!ageRes.ok) return ageRes;

  const abvRes = parseOptionalNumber(rec.abv, 'Alcoholpercentage', 0, 100, false);
  if (!abvRes.ok) return abvRes;

  const volRes = parseOptionalNumber(rec.volume_cl, 'Inhoud (cl)', 1, 1000, true);
  if (!volRes.ok) return volRes;

  const priceRes = parseOptionalNumber(rec.price_eur, 'Prijs', 0, 100000, false);
  if (!priceRes.ok) return priceRes;

  const ratingRes = parseOptionalNumber(rec.rating, 'Score', 0, 10, false);
  if (!ratingRes.ok) return ratingRes;

  const dateRes = parseOptionalDate(rec.tasted_at, 'Datum');
  if (!dateRes.ok) return dateRes;

  const photoRes = parsePhotoUrl(rec.photo_url);
  if (!photoRes.ok) return photoRes;

  return {
    ok: true,
    value: {
      name,
      distillery: cleanOptionalText(rec.distillery, 120),
      category,
      style: cleanOptionalText(rec.style, 80),
      country: cleanOptionalText(rec.country, 100),
      status,
      fill_level: fillLevel,
      age_years: ageRes.value,
      abv: abvRes.value !== null ? Math.round(abvRes.value * 10) / 10 : null,
      volume_cl: volRes.value,
      price_eur: priceRes.value,
      shop: cleanOptionalText(rec.shop, 120),
      rating: ratingRes.value !== null ? Math.round(ratingRes.value * 10) / 10 : null,
      tasted_at: dateRes.value,
      tasting_notes: cleanOptionalText(rec.tasting_notes, 2000),
      photo_url: photoRes.value,
    },
  };
}

export function applySpiritPatch(
  current: Spirit,
  patch: unknown,
): ParseResult<{ input: SpiritInput; removedPhotoUrl: string | null }> {
  if (!patch || typeof patch !== 'object') {
    return { ok: false, error: 'Ongeldige wijziging' };
  }
  const merged = {
    name: current.name,
    distillery: current.distillery,
    category: current.category,
    style: current.style,
    country: current.country,
    status: current.status,
    fill_level: current.fill_level,
    age_years: current.age_years,
    abv: current.abv,
    volume_cl: current.volume_cl,
    price_eur: current.price_eur,
    shop: current.shop,
    rating: current.rating,
    tasted_at: current.tasted_at,
    tasting_notes: current.tasting_notes,
    photo_url: current.photo_url,
    ...(patch as Record<string, unknown>),
  };

  const parsed = parseSpiritInput(merged);
  if (!parsed.ok) return parsed;

  const removedPhotoUrl =
    current.photo_url && current.photo_url !== parsed.value.photo_url ? current.photo_url : null;

  return { ok: true, value: { input: parsed.value, removedPhotoUrl } };
}
