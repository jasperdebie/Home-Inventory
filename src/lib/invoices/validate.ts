// Invoervalidatie en patch-logica voor de API van "Facturen". Puur, zodat node:test het kan laden.
import {
  MAX_FILES, MAX_WARRANTY_MONTHS, fileKindFromUrl, isDateKey, warrantyEndDate,
  type Invoice, type InvoiceFile,
} from './shared.ts';

export interface InvoiceInput {
  title: string;
  store: string | null;
  purchase_date: string;
  warranty_months: number | null;
  warranty_until: string | null;
  warranty_until_manual: boolean;
  files: InvoiceFile[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

const EDITABLE_FIELDS = [
  'title', 'store', 'purchase_date', 'warranty_months', 'warranty_until', 'warranty_until_manual', 'files',
] as const;

function parseMonths(value: unknown): Result<number | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > MAX_WARRANTY_MONTHS) {
    return fail(`Garantietermijn moet een geheel aantal maanden zijn (0 tot ${MAX_WARRANTY_MONTHS})`);
  }
  return { ok: true, value: n === 0 ? null : n };
}

function parseFiles(value: unknown): Result<InvoiceFile[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail('Ongeldige bestanden');
  if (value.length > MAX_FILES) return fail(`Maximaal ${MAX_FILES} bestanden per factuur`);
  const files: InvoiceFile[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const url = typeof item === 'object' && item !== null ? (item as Record<string, unknown>).url : item;
    const kind = fileKindFromUrl(url);
    if (!kind) return fail('Ongeldig bestand');
    if (seen.has(url as string)) continue;
    seen.add(url as string);
    // De soort volgt altijd uit de URL, nooit uit wat de client meestuurt.
    files.push({ url: url as string, kind });
  }
  return { ok: true, value: files };
}

/**
 * Valideert een volledige factuur.
 * Automatisch einde garantie: altijd berekend, een meegestuurde datum telt niet.
 * Handmatig einde garantie: de opgegeven datum, niet vóór de aankoopdatum.
 */
export function parseInvoiceInput(body: unknown): Result<InvoiceInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const title = typeof b.title === 'string' ? b.title.trim() : '';
  if (!title) return fail('Omschrijving is verplicht');
  if (title.length > 200) return fail('Omschrijving is te lang (max. 200 tekens)');

  const store = typeof b.store === 'string' && b.store.trim() ? b.store.trim().slice(0, 200) : null;

  if (!isDateKey(b.purchase_date)) return fail('Ongeldige aankoopdatum');
  const purchaseDate = b.purchase_date;

  const months = parseMonths(b.warranty_months);
  if (!months.ok) return months;

  const manual = b.warranty_until_manual === true;
  let until: string | null;
  if (manual) {
    if (!isDateKey(b.warranty_until)) return fail('Ongeldige datum voor einde garantie');
    if (b.warranty_until < purchaseDate) return fail('Einde garantie kan niet vóór de aankoopdatum liggen');
    until = b.warranty_until;
  } else {
    until = warrantyEndDate(purchaseDate, months.value);
  }

  const files = parseFiles(b.files);
  if (!files.ok) return files;

  return {
    ok: true,
    value: {
      title,
      store,
      purchase_date: purchaseDate,
      warranty_months: months.value,
      warranty_until: until,
      warranty_until_manual: manual,
      files: files.value,
    },
  };
}

/**
 * Past een gedeeltelijke wijziging toe op een bestaande factuur.
 * Een handmatig einde garantie blijft staan als datum of termijn wijzigt;
 * `warranty_until_manual: false` meesturen zet het terug op automatisch.
 */
export function applyInvoicePatch(
  current: Invoice,
  body: unknown,
): Result<{ input: InvoiceInput; removedUrls: string[] }> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  const parsed = parseInvoiceInput(merged);
  if (!parsed.ok) return parsed;

  const kept = new Set(parsed.value.files.map((f) => f.url));
  const removedUrls = current.files.map((f) => f.url).filter((url) => !kept.has(url));
  return { ok: true, value: { input: parsed.value, removedUrls } };
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
