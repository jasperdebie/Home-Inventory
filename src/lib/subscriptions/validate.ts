// Invoervalidatie en patch-logica voor de API van "Abonnementen". Puur, zodat node:test het kan laden.
import {
  BILLING_CYCLES,
  isDateKey,
  SUBSCRIPTION_CATEGORIES,
  type BillingCycle,
  type Subscription,
  type SubscriptionCategory,
  type SubscriptionOwner,
  type SubscriptionStatus,
} from './shared.ts';

export interface SubscriptionInput {
  name: string;
  provider: string | null;
  category: SubscriptionCategory;
  amount_eur: number;
  billing_cycle: BillingCycle;
  owner: SubscriptionOwner;
  shared_with: string | null;
  status: SubscriptionStatus;
  renewal_date: string | null;
  notice_days: number;
  auto_renew: boolean;
  manage_url: string | null;
  notes: string | null;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

const VALID_CYCLES = new Set<string>(BILLING_CYCLES.map((c) => c.value));
const VALID_CATEGORIES = new Set<string>(SUBSCRIPTION_CATEGORIES.map((c) => c.value));
const VALID_OWNERS = new Set<string>(['shared', 'person_1', 'person_2']);
const VALID_STATUSES = new Set<string>(['active', 'paused', 'cancelled']);

const EDITABLE_FIELDS = [
  'name',
  'provider',
  'category',
  'amount_eur',
  'billing_cycle',
  'owner',
  'shared_with',
  'status',
  'renewal_date',
  'notice_days',
  'auto_renew',
  'manage_url',
  'notes',
] as const;

function parseOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function parseManageUrl(value: unknown): Result<string | null> {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  if (typeof value !== 'string') return fail('Ongeldige link');
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fail('Link moet starten met http:// of https://');
    }
    return { ok: true, value: parsed.toString().slice(0, 500) };
  } catch {
    return fail('Ongeldige link naar klantenzone');
  }
}

export function parseSubscriptionInput(body: unknown): Result<SubscriptionInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;

  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) return fail('Naam van het abonnement is verplicht');
  if (name.length > 200) return fail('Naam is te lang (max. 200 tekens)');

  const rawAmount = typeof b.amount_eur === 'string' ? b.amount_eur.trim().replace(',', '.') : b.amount_eur;
  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount < 0 || amount > 999_999.99) {
    return fail('Bedrag moet een geldig positief getal zijn');
  }

  const cycle = typeof b.billing_cycle === 'string' ? b.billing_cycle : 'monthly';
  if (!VALID_CYCLES.has(cycle)) return fail('Ongeldige betaalperiode');

  const category = typeof b.category === 'string' ? b.category : 'other';
  if (!VALID_CATEGORIES.has(category)) return fail('Ongeldige categorie');

  const owner = typeof b.owner === 'string' ? b.owner : 'shared';
  if (!VALID_OWNERS.has(owner)) return fail('Ongeldige eigenaar');

  const status = typeof b.status === 'string' ? b.status : 'active';
  if (!VALID_STATUSES.has(status)) return fail('Ongeldige status');

  let renewalDate: string | null = null;
  if (b.renewal_date !== null && b.renewal_date !== undefined && b.renewal_date !== '') {
    if (!isDateKey(b.renewal_date)) return fail('Ongeldige verlengdatum');
    renewalDate = b.renewal_date;
  }

  let noticeDays = 0;
  if (b.notice_days !== null && b.notice_days !== undefined && b.notice_days !== '') {
    const n = Number(b.notice_days);
    if (!Number.isInteger(n) || n < 0 || n > 365) {
      return fail('Opzegtermijn moet een geheel aantal dagen tussen 0 en 365 zijn');
    }
    noticeDays = n;
  }

  const manageUrl = parseManageUrl(b.manage_url);
  if (!manageUrl.ok) return manageUrl;

  return {
    ok: true,
    value: {
      name,
      provider: parseOptionalText(b.provider, 120),
      category: category as SubscriptionCategory,
      amount_eur: Math.round(amount * 100) / 100,
      billing_cycle: cycle as BillingCycle,
      owner: owner as SubscriptionOwner,
      shared_with: parseOptionalText(b.shared_with, 100),
      status: status as SubscriptionStatus,
      renewal_date: renewalDate,
      notice_days: noticeDays,
      auto_renew: b.auto_renew !== false,
      manage_url: manageUrl.value,
      notes: parseOptionalText(b.notes, 2000),
    },
  };
}

export function applySubscriptionPatch(current: Subscription, body: unknown): Result<SubscriptionInput> {
  if (typeof body !== 'object' || body === null) return fail('Ongeldige invoer');
  const b = body as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...current };
  for (const field of EDITABLE_FIELDS) {
    if (field in b) merged[field] = b[field];
  }
  return parseSubscriptionInput(merged);
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
