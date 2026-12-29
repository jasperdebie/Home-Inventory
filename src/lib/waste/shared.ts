// Gedeelde types en pure logica voor de automatische afvalkalender (Recycle! / Fost Plus).
// Geen imports en geen 'use client': API-routes, hooks én node:test laden dit bestand rechtstreeks.
// Datums zijn 'YYYY-MM-DD'-strings; rekenen gebeurt in UTC-dagen zodat zomertijd niet meespeelt.

export const DEFAULT_MORNING_CUTOFF_HOUR = 10;

export interface WasteSettings {
  zipcode_id: string;
  postal_code: string;
  city_name: string;
  street_id: string;
  street_name: string;
  house_number: string;
  morning_cutoff_hour: number;
}

export interface WasteCollection {
  date: string; // 'YYYY-MM-DD' (ophaaldag)
  fractionId: string;
  fractionName: string;
  color: string | null;
  exceptionReason: string | null;
  acknowledged: boolean;
}

export interface WasteSnapshot {
  configured: boolean;
  settings: WasteSettings | null;
  collections: WasteCollection[];
  fetchedAt: string | null;
  error?: string;
}

export interface ZipcodeOption {
  id: string;
  code: string;
  cityName: string;
  label: string;
}

export interface StreetOption {
  id: string;
  name: string;
}

export interface RawRecycleCollection {
  id?: string;
  type?: string;
  timestamp?: string;
  isDeleted?: boolean;
  exception?: {
    replacedBy?: unknown;
    replaces?: unknown;
    reason?: {
      name?: Record<string, string | undefined>;
    };
  };
  fraction?: {
    id?: string;
    name?: Record<string, string | undefined>;
    color?: string;
    colors?: {
      base?: string;
      accent?: string;
      text?: string;
    };
  };
}

// ─── Datumhulpjes ────────────────────────────────────────────

const DAY_MS = 86400000;
const WEEKDAY_SHORT = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const MONTH_SHORT = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function parts(key: string): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
}

function toDays(key: string): number {
  const [y, m, d] = parts(key);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function fromDays(days: number): string {
  const dt = new Date(days * DAY_MS);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromDays(toDays(value)) === value;
}

export function addDays(key: string, n: number): string {
  return fromDays(toDays(key) + n);
}

export function daysBetween(from: string, to: string): number {
  return toDays(to) - toDays(from);
}

function isoWeekday(key: string): number {
  const dow = new Date(toDays(key) * DAY_MS).getUTCDay();
  return dow === 0 ? 7 : dow;
}

export function formatShortWasteDate(key: string): string {
  const [, m, d] = parts(key);
  return `${WEEKDAY_SHORT[isoWeekday(key) - 1]} ${d} ${MONTH_SHORT[m - 1]}`;
}

// ─── Recycle! parsing ────────────────────────────────────────

function validHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : null;
}

function localizedName(names: Record<string, string | undefined> | undefined): string | null {
  if (!names) return null;
  for (const key of ['nl', 'en', 'fr', 'de']) {
    const v = names[key]?.trim();
    if (v) return v;
  }
  return null;
}

/**
 * Zet ruwe items van de Fost Plus Recycle! API om naar gesorteerde, ontdubbelde ophalingen.
 * Verplaatste (replacedBy) of verwijderde items worden overgeslagen.
 */
export function parseRecycleCollections(rawItems: RawRecycleCollection[]): Omit<WasteCollection, 'acknowledged'>[] {
  const seen = new Set<string>();
  const result: Omit<WasteCollection, 'acknowledged'>[] = [];

  for (const item of rawItems) {
    if (!item || item.type !== 'collection' || item.isDeleted) continue;
    if (item.exception?.replacedBy) continue;

    const date = typeof item.timestamp === 'string' ? item.timestamp.slice(0, 10) : '';
    if (!isDateKey(date)) continue;

    const fractionId = item.fraction?.id?.trim();
    const fractionName = localizedName(item.fraction?.name);
    if (!fractionId || !fractionName) continue;

    const dedupeKey = `${date}::${fractionId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const color = validHexColor(item.fraction?.colors?.base) ?? validHexColor(item.fraction?.color);
    const exceptionReason = item.exception?.replaces ? localizedName(item.exception?.reason?.name) : null;

    result.push({
      date,
      fractionId,
      fractionName,
      color,
      exceptionReason,
    });
  }

  result.sort((a, b) => a.date.localeCompare(b.date) || a.fractionName.localeCompare(b.fractionName, 'nl-BE'));
  return result;
}

// ─── Zichtbaarheid & weergave ────────────────────────────────

export function wasteItemKey(collection: Pick<WasteCollection, 'date' | 'fractionId'>): string {
  return `${collection.date}::${collection.fractionId}`;
}

/**
 * Een ophaling is actief in "Te doen" wanneer:
 * - ze nog niet is afgevinkt ("staat buiten"), én
 * - het de dag vóór de ophaling is (diff === 1), óf
 * - het de ophaaldag zelf is (diff === 0) vóór `cutoffHour` (standaard 10u).
 */
export function isWasteActive(
  collection: Pick<WasteCollection, 'date' | 'acknowledged'>,
  todayKey: string,
  currentHour: number,
  cutoffHour: number = DEFAULT_MORNING_CUTOFF_HOUR,
): boolean {
  if (collection.acknowledged) return false;
  const diff = daysBetween(todayKey, collection.date);
  if (diff === 1) return true;
  if (diff === 0) return currentHour < cutoffHour;
  return false;
}

export function selectActiveWaste(
  collections: WasteCollection[],
  todayKey: string,
  currentHour: number,
  cutoffHour: number = DEFAULT_MORNING_CUTOFF_HOUR,
): WasteCollection[] {
  return collections
    .filter((c) => isWasteActive(c, todayKey, currentHour, cutoffHour))
    .sort((a, b) => a.date.localeCompare(b.date) || a.fractionName.localeCompare(b.fractionName, 'nl-BE'));
}

export function selectUpcomingWaste(
  collections: WasteCollection[],
  todayKey: string,
  windowDays = 14,
): WasteCollection[] {
  return collections
    .filter((c) => {
      const diff = daysBetween(todayKey, c.date);
      return diff >= 0 && diff <= windowDays;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.fractionName.localeCompare(b.fractionName, 'nl-BE'));
}

export function wasteDueLabel(
  collectionDate: string,
  todayKey: string,
  exceptionReason?: string | null,
): string {
  const diff = daysBetween(todayKey, collectionDate);
  let base: string;
  if (diff === 0) base = 'Vandaag opgehaald';
  else if (diff === 1) base = 'Morgen opgehaald';
  else base = formatShortWasteDate(collectionDate);

  return exceptionReason ? `${base} · ${exceptionReason}` : base;
}

export function wasteIcon(fractionName: string): string {
  const n = fractionName.toLowerCase();
  if (n.includes('pmd')) return '♻️';
  if (n.includes('papier') || n.includes('karton')) return '📦';
  if (n.includes('gft') || n.includes('groen') || n.includes('tuin') || n.includes('snoei') || n.includes('kerstboom') || n.includes('kerstbomen')) {
    return '🌿';
  }
  if (n.includes('glas')) return '🍾';
  if (n.includes('textiel') || n.includes('kled')) return '👕';
  if (n.includes('kga') || n.includes('gevaarlijk') || n.includes('chemisch')) return '🔋';
  return '🗑️';
}

// ─── Validatie ───────────────────────────────────────────────

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseWasteSettingsInput(body: unknown): ValidationResult<WasteSettings> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Ongeldige invoer' };
  }
  const b = body as Record<string, unknown>;
  const req = (key: string): string | null => {
    const v = typeof b[key] === 'string' ? b[key].trim() : '';
    return v.length > 0 && v.length <= 200 ? v : null;
  };

  const zipcode_id = req('zipcode_id');
  const postal_code = req('postal_code');
  const city_name = req('city_name');
  const street_id = req('street_id');
  const street_name = req('street_name');
  const house_number = req('house_number');

  if (!zipcode_id || !postal_code || !city_name) {
    return { ok: false, error: 'Kies een geldige postcode uit de lijst' };
  }
  if (!street_id || !street_name) {
    return { ok: false, error: 'Kies een geldige straat uit de lijst' };
  }
  if (!house_number) {
    return { ok: false, error: 'Vul een huisnummer in' };
  }

  let cutoff = DEFAULT_MORNING_CUTOFF_HOUR;
  if (b.morning_cutoff_hour !== undefined && b.morning_cutoff_hour !== null) {
    const n = Number(b.morning_cutoff_hour);
    if (!Number.isInteger(n) || n < 0 || n > 23) {
      return { ok: false, error: 'Ophaaluur moet tussen 0 en 23 liggen' };
    }
    cutoff = n;
  }

  return {
    ok: true,
    value: {
      zipcode_id,
      postal_code,
      city_name,
      street_id,
      street_name,
      house_number,
      morning_cutoff_hour: cutoff,
    },
  };
}
