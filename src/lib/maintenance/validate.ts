// Invoervalidatie en patch-logica voor "Woningonderhoud & Klusjes". Puur, zodat node:test het kan laden.
import {
  isDateKey,
  isValidMaintenancePhotoUrl,
  MAINTENANCE_AREAS,
  MAX_PROJECT_PHOTOS,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  type HouseProject,
  type MaintenanceArea,
  type MaintenanceItem,
  type MaintenancePhoto,
  type ProjectPriority,
  type ProjectStatus,
} from './shared.ts';

export interface MaintenanceHomeInput {
  name: string;
  address: string | null;
}

export interface MaintenanceItemInput {
  home_id: string | null;
  title: string;
  area: MaintenanceArea;
  interval_months: number;
  last_done_date: string | null;
  next_due_date: string;
  provider: string | null;
  estimated_cost_eur: number | null;
  notes: string | null;
  photo_url: string | null;
}

export interface MaintenanceLogInput {
  done_date: string;
  provider: string | null;
  cost_eur: number | null;
  invoice_id: string | null;
  photo_url: string | null;
  notes: string | null;
}

export interface HouseProjectInput {
  home_id: string | null;
  title: string;
  area: MaintenanceArea;
  status: ProjectStatus;
  priority: ProjectPriority;
  estimated_cost_eur: number | null;
  actual_cost_eur: number | null;
  target_date: string | null;
  invoice_id: string | null;
  notes: string | null;
  photos: MaintenancePhoto[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

const VALID_AREAS = new Set<string>(MAINTENANCE_AREAS.map((a) => a.value));
const VALID_STATUSES = new Set<string>(PROJECT_STATUSES.map((s) => s.value));
const VALID_PRIORITIES = new Set<string>(PROJECT_PRIORITIES.map((p) => p.value));

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function parseOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function parseOptionalMoney(value: unknown, label: string): Result<number | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const raw = typeof value === 'string' ? value.trim().replace(',', '.') : value;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 999_999.99) {
    return fail(`${label} moet een geldig positief bedrag zijn`);
  }
  return { ok: true, value: Math.round(n * 100) / 100 };
}

function parseOptionalPhotoUrl(value: unknown): Result<string | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (!isValidMaintenancePhotoUrl(value)) return fail('Ongeldige foto-URL');
  return { ok: true, value };
}

function parseOptionalUuid(value: unknown, label: string): Result<string | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (typeof value !== 'string' || !isUuid(value)) return fail(`Ongeldige ${label}`);
  return { ok: true, value };
}

function parsePhotos(value: unknown): Result<MaintenancePhoto[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail('Ongeldige fotolijst');
  if (value.length > MAX_PROJECT_PHOTOS) return fail(`Maximaal ${MAX_PROJECT_PHOTOS} foto's per klusje`);

  const out: MaintenancePhoto[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'object' || item === null) return fail('Ongeldige foto');
    const rec = item as Record<string, unknown>;
    if (!isValidMaintenancePhotoUrl(rec.url)) return fail('Ongeldige foto-URL');
    if (seen.has(rec.url)) continue;
    seen.add(rec.url);
    out.push({ url: rec.url, caption: parseOptionalText(rec.caption, 120) });
  }
  return { ok: true, value: out };
}

export function parseMaintenanceHomeInput(body: unknown): Result<MaintenanceHomeInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) return fail('Naam van de woning is verplicht');
  if (name.length > 120) return fail('Naam is te lang (max. 120 tekens)');
  return {
    ok: true,
    value: {
      name,
      address: parseOptionalText(b.address, 240),
    },
  };
}

export function parseMaintenanceItemInput(body: unknown): Result<MaintenanceItemInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const homeId = parseOptionalUuid(b.home_id, 'woning');
  if (!homeId.ok) return homeId;

  const title = typeof b.title === 'string' ? b.title.trim() : '';
  if (!title) return fail('Titel is verplicht');
  if (title.length > 200) return fail('Titel is te lang (max. 200 tekens)');

  const area = typeof b.area === 'string' ? b.area : 'general';
  if (!VALID_AREAS.has(area)) return fail('Ongeldige ruimte/categorie');

  const interval = Number(b.interval_months);
  if (!Number.isInteger(interval) || interval < 1 || interval > 120) {
    return fail('Interval moet tussen 1 en 120 maanden liggen');
  }

  let lastDone: string | null = null;
  if (b.last_done_date !== null && b.last_done_date !== undefined && b.last_done_date !== '') {
    if (!isDateKey(b.last_done_date)) return fail('Ongeldige datum voor laatst uitgevoerd');
    lastDone = b.last_done_date;
  }

  if (!isDateKey(b.next_due_date)) return fail('Ongeldige vervaldatum');

  const est = parseOptionalMoney(b.estimated_cost_eur, 'Geschatte kostprijs');
  if (!est.ok) return est;

  const photo = parseOptionalPhotoUrl(b.photo_url);
  if (!photo.ok) return photo;

  return {
    ok: true,
    value: {
      home_id: homeId.value,
      title,
      area: area as MaintenanceArea,
      interval_months: interval,
      last_done_date: lastDone,
      next_due_date: b.next_due_date,
      provider: parseOptionalText(b.provider, 160),
      estimated_cost_eur: est.value,
      notes: parseOptionalText(b.notes, 2000),
      photo_url: photo.value,
    },
  };
}

const EDITABLE_ITEM_FIELDS = [
  'home_id',
  'title',
  'area',
  'interval_months',
  'last_done_date',
  'next_due_date',
  'provider',
  'estimated_cost_eur',
  'notes',
  'photo_url',
] as const;

export function applyMaintenanceItemPatch(
  current: MaintenanceItem,
  body: unknown,
): Result<{ input: MaintenanceItemInput; removedPhotoUrls: string[] }> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_ITEM_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  const parsed = parseMaintenanceItemInput(merged);
  if (!parsed.ok) return parsed;

  const removedPhotoUrls =
    current.photo_url && current.photo_url !== parsed.value.photo_url ? [current.photo_url] : [];
  return { ok: true, value: { input: parsed.value, removedPhotoUrls } };
}

export function parseMaintenanceLogInput(body: unknown): Result<MaintenanceLogInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  if (!isDateKey(b.done_date)) return fail('Ongeldige uitvoerdatum');

  const cost = parseOptionalMoney(b.cost_eur, 'Kostprijs');
  if (!cost.ok) return cost;

  const invoiceId = parseOptionalUuid(b.invoice_id, 'factuurkoppeling');
  if (!invoiceId.ok) return invoiceId;

  const photo = parseOptionalPhotoUrl(b.photo_url);
  if (!photo.ok) return photo;

  return {
    ok: true,
    value: {
      done_date: b.done_date,
      provider: parseOptionalText(b.provider, 160),
      cost_eur: cost.value,
      invoice_id: invoiceId.value,
      photo_url: photo.value,
      notes: parseOptionalText(b.notes, 2000),
    },
  };
}

export function parseHouseProjectInput(body: unknown): Result<HouseProjectInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const homeId = parseOptionalUuid(b.home_id, 'woning');
  if (!homeId.ok) return homeId;

  const title = typeof b.title === 'string' ? b.title.trim() : '';
  if (!title) return fail('Titel van het klusje is verplicht');
  if (title.length > 200) return fail('Titel is te lang (max. 200 tekens)');

  const area = typeof b.area === 'string' ? b.area : 'general';
  if (!VALID_AREAS.has(area)) return fail('Ongeldige ruimte/categorie');

  const status = typeof b.status === 'string' ? b.status : 'idea';
  if (!VALID_STATUSES.has(status)) return fail('Ongeldige status');

  const priority = typeof b.priority === 'string' ? b.priority : 'medium';
  if (!VALID_PRIORITIES.has(priority)) return fail('Ongeldige prioriteit');

  const est = parseOptionalMoney(b.estimated_cost_eur, 'Kostenraming');
  if (!est.ok) return est;

  const actual = parseOptionalMoney(b.actual_cost_eur, 'Werkelijke kostprijs');
  if (!actual.ok) return actual;

  let targetDate: string | null = null;
  if (b.target_date !== null && b.target_date !== undefined && b.target_date !== '') {
    if (!isDateKey(b.target_date)) return fail('Ongeldige streefdatum');
    targetDate = b.target_date;
  }

  const invoiceId = parseOptionalUuid(b.invoice_id, 'factuurkoppeling');
  if (!invoiceId.ok) return invoiceId;

  const photos = parsePhotos(b.photos);
  if (!photos.ok) return photos;

  return {
    ok: true,
    value: {
      home_id: homeId.value,
      title,
      area: area as MaintenanceArea,
      status: status as ProjectStatus,
      priority: priority as ProjectPriority,
      estimated_cost_eur: est.value,
      actual_cost_eur: actual.value,
      target_date: targetDate,
      invoice_id: invoiceId.value,
      notes: parseOptionalText(b.notes, 2000),
      photos: photos.value,
    },
  };
}

const EDITABLE_PROJECT_FIELDS = [
  'home_id',
  'title',
  'area',
  'status',
  'priority',
  'estimated_cost_eur',
  'actual_cost_eur',
  'target_date',
  'invoice_id',
  'notes',
  'photos',
] as const;

export function applyHouseProjectPatch(
  current: HouseProject,
  body: unknown,
): Result<{ input: HouseProjectInput; removedPhotoUrls: string[] }> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_PROJECT_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  const parsed = parseHouseProjectInput(merged);
  if (!parsed.ok) return parsed;

  const kept = new Set(parsed.value.photos.map((p) => p.url));
  const removedPhotoUrls = current.photos.map((p) => p.url).filter((url) => !kept.has(url));
  return { ok: true, value: { input: parsed.value, removedPhotoUrls } };
}
