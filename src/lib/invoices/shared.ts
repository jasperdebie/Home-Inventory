// Gedeelde types en pure logica voor de module "Facturen".
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.
// Datums zijn 'YYYY-MM-DD'-strings; de datumhulpjes komen uit de module "Taken".
import { addMonths, daysBetween, formatLongDate, isDateKey, todayKey } from '../tasks/shared.ts';

export { formatLongDate, isDateKey, todayKey };

export type FileKind = 'image' | 'pdf';
export type WarrantyStatus = 'none' | 'active' | 'expiring' | 'expired';

export interface InvoiceFile {
  id?: string;
  url: string;
  kind: FileKind;
}

export interface Invoice {
  id: string;
  title: string;
  store: string | null;
  purchase_date: string;
  warranty_months: number | null;
  warranty_until: string | null;
  warranty_until_manual: boolean;
  created_at: string;
  files: InvoiceFile[];
}

/** Onder dit aantal dagen resterende garantie tonen we "verloopt binnenkort". */
export const EXPIRING_SOON_DAYS = 60;

/** Snelkeuzes voor de garantietermijn in maanden; 0 = geen garantie. */
export const WARRANTY_PRESETS = [0, 6, 12, 24, 36, 60];
export const DEFAULT_WARRANTY_MONTHS = 24;
export const MAX_WARRANTY_MONTHS = 1200;
export const MAX_FILES = 20;

export const WARRANTY_STATUSES: { status: WarrantyStatus; label: string }[] = [
  { status: 'active', label: 'Onder garantie' },
  { status: 'expiring', label: 'Verloopt binnenkort' },
  { status: 'expired', label: 'Verlopen' },
  { status: 'none', label: 'Geen garantie' },
];

// Oudere facturen: bestanden op schijf. Nieuwe facturen: bestanden in Google Drive.
const UPLOAD_URL_PATTERN = /^\/api\/uploads\/[0-9a-f-]{36}\.(webp|pdf)$/;
export const DRIVE_URL_PREFIX = '/api/invoice-files/';
export const DRIVE_FILE_PATTERN = /^([A-Za-z0-9_-]{10,100})\.(webp|pdf)$/;

/** Soort bestand volgens de upload-URL, of null als het geen eigen upload is. */
export function fileKindFromUrl(url: unknown): FileKind | null {
  if (typeof url !== 'string') return null;
  const local = UPLOAD_URL_PATTERN.exec(url);
  const drive = url.startsWith(DRIVE_URL_PREFIX) ? DRIVE_FILE_PATTERN.exec(url.slice(DRIVE_URL_PREFIX.length)) : null;
  const ext = local ? local[1] : drive ? drive[2] : null;
  if (!ext) return null;
  return ext === 'pdf' ? 'pdf' : 'image';
}

/** Laatste dag van de garantie. Geen of 0 maanden = geen garantie (null). */
export function warrantyEndDate(purchaseDate: string, months: number | null): string | null {
  if (!months || months <= 0) return null;
  return addMonths(purchaseDate, months);
}

export function warrantyStatus(until: string | null, today: string): WarrantyStatus {
  if (!until) return 'none';
  const diff = daysBetween(today, until);
  if (diff < 0) return 'expired';
  if (diff <= EXPIRING_SOON_DAYS) return 'expiring';
  return 'active';
}

/** Aantal volle maanden van `from` tot en met `to`. */
function fullMonthsBetween(from: string, to: string): number {
  let n = 0;
  while (addMonths(from, n + 1) <= to) n++;
  return n;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function durationLabel(months: number): string {
  if (months < 24) return plural(months, 'maand', 'maanden');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0 ? `${years} jaar` : `${years} jaar en ${plural(rest, 'maand', 'maanden')}`;
}

/** Korte tekst naast de badge, bv. "nog 14 maanden" of "verlopen op 3 maart 2026". */
export function warrantyLabel(until: string | null, today: string): string {
  const status = warrantyStatus(until, today);
  if (status === 'none' || !until) return 'Geen garantie';
  if (status === 'expired') return `Verlopen op ${formatLongDate(until)}`;
  const days = daysBetween(today, until);
  if (days === 0) return 'Laatste dag garantie';
  if (status === 'expiring') return `Nog ${plural(days, 'dag', 'dagen')}`;
  return `Nog ${durationLabel(fullMonthsBetween(today, until))}`;
}

/** Tekst voor een garantietermijn, bv. "2 jaar" of "18 maanden". */
export function warrantyTermLabel(months: number | null): string {
  if (!months) return 'Geen garantie';
  if (months % 12 === 0) return `${months / 12} jaar`;
  return durationLabel(months);
}

export type InvoiceSort = 'purchase_desc' | 'warranty_asc';

export function sortInvoices(list: Invoice[], sort: InvoiceSort): Invoice[] {
  const copy = [...list];
  if (sort === 'purchase_desc') {
    return copy.sort(
      (a, b) => b.purchase_date.localeCompare(a.purchase_date) || a.title.localeCompare(b.title),
    );
  }
  // Einde garantie oplopend; zonder garantie achteraan.
  return copy.sort((a, b) => {
    if (a.warranty_until !== b.warranty_until) {
      if (!a.warranty_until) return 1;
      if (!b.warranty_until) return -1;
      return a.warranty_until.localeCompare(b.warranty_until);
    }
    return a.title.localeCompare(b.title);
  });
}

export function matchesSearch(invoice: Invoice, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return invoice.title.toLowerCase().includes(q) || (invoice.store ?? '').toLowerCase().includes(q);
}
