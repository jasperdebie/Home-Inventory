// Invoervalidatie en patch-logica voor de API van "Kadobonnen". Puur, zodat node:test het kan laden.
import {
  isDateKey,
  MAX_VOUCHER_FILES,
  voucherFileKindFromUrl,
  type Voucher,
  type VoucherFile,
  type VoucherOwner,
  type VoucherStatus,
} from './shared.ts';

export interface VoucherInput {
  store: string;
  title: string | null;
  initial_amount_eur: number | null;
  remaining_amount_eur: number | null;
  code: string | null;
  pin: string | null;
  owner: VoucherOwner;
  received_from: string | null;
  received_date: string | null;
  expires_at: string | null;
  status: VoucherStatus;
  notes: string | null;
  files: VoucherFile[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

const VALID_OWNERS = new Set<string>(['shared', 'person_1', 'person_2']);
const VALID_STATUSES = new Set<string>(['active', 'used', 'expired']);

const EDITABLE_FIELDS = [
  'store',
  'title',
  'initial_amount_eur',
  'remaining_amount_eur',
  'code',
  'pin',
  'owner',
  'received_from',
  'received_date',
  'expires_at',
  'status',
  'notes',
  'files',
] as const;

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

function parseOptionalDate(value: unknown, label: string): Result<string | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (!isDateKey(value)) return fail(`Ongeldige ${label}`);
  return { ok: true, value };
}

function parseFiles(value: unknown): Result<VoucherFile[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return fail('Ongeldige bijlagen');
  if (value.length > MAX_VOUCHER_FILES) return fail(`Maximaal ${MAX_VOUCHER_FILES} bijlagen per kadobon`);

  const out: VoucherFile[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const url = typeof item === 'object' && item !== null ? (item as Record<string, unknown>).url : item;
    const kind = voucherFileKindFromUrl(url);
    if (!kind) return fail('Ongeldige bijlage-URL');
    if (seen.has(url as string)) continue;
    seen.add(url as string);
    out.push({ url: url as string, kind });
  }
  return { ok: true, value: out };
}

export function parseVoucherInput(body: unknown): Result<VoucherInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const store = typeof b.store === 'string' ? b.store.trim() : '';
  if (!store) return fail('Winkel of zaak is verplicht');
  if (store.length > 200) return fail('Winkelnaam is te lang (max. 200 tekens)');

  const initial = parseOptionalMoney(b.initial_amount_eur, 'Beginbedrag');
  if (!initial.ok) return initial;

  const remainingProvided = 'remaining_amount_eur' in b && b.remaining_amount_eur !== undefined;
  const remaining = remainingProvided
    ? parseOptionalMoney(b.remaining_amount_eur, 'Restbedrag')
    : { ok: true as const, value: initial.value };
  if (!remaining.ok) return remaining;

  const owner = typeof b.owner === 'string' ? b.owner : 'shared';
  if (!VALID_OWNERS.has(owner)) return fail('Ongeldige eigenaar');

  const status = typeof b.status === 'string' ? b.status : 'active';
  if (!VALID_STATUSES.has(status)) return fail('Ongeldige status');

  const receivedDate = parseOptionalDate(b.received_date, 'ontvangstdatum');
  if (!receivedDate.ok) return receivedDate;

  const expiresAt = parseOptionalDate(b.expires_at, 'vervaldatum');
  if (!expiresAt.ok) return expiresAt;

  const files = parseFiles(b.files);
  if (!files.ok) return files;

  return {
    ok: true,
    value: {
      store,
      title: parseOptionalText(b.title, 200),
      initial_amount_eur: initial.value,
      remaining_amount_eur: remaining.value,
      code: parseOptionalText(b.code, 160),
      pin: parseOptionalText(b.pin, 60),
      owner: owner as VoucherOwner,
      received_from: parseOptionalText(b.received_from, 120),
      received_date: receivedDate.value,
      expires_at: expiresAt.value,
      status: status as VoucherStatus,
      notes: parseOptionalText(b.notes, 2000),
      files: files.value,
    },
  };
}

export function applyVoucherPatch(
  current: Voucher,
  body: unknown,
): Result<{ input: VoucherInput; removedFileUrls: string[] }> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  const parsed = parseVoucherInput(merged);
  if (!parsed.ok) return parsed;

  const kept = new Set(parsed.value.files.map((f) => f.url));
  const removedFileUrls = current.files.map((f) => f.url).filter((url) => !kept.has(url));
  return { ok: true, value: { input: parsed.value, removedFileUrls } };
}
