// Gedeelde types en pure logica voor de module "Abonnementen & Vaste kosten".
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.
import { addDays, addMonths, daysBetween, formatLongDate, isDateKey, todayKey } from '../tasks/shared.ts';

export { formatLongDate, isDateKey, todayKey };

export type BillingCycle = 'monthly' | 'quarterly' | 'semi_annual' | 'yearly';
export type SubscriptionOwner = 'shared' | 'person_1' | 'person_2';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';
export type SubscriptionCategory =
  | 'internet_mobile'
  | 'streaming'
  | 'insurance'
  | 'energy_water'
  | 'housing'
  | 'sport_health'
  | 'software'
  | 'mobility'
  | 'other';

export interface Subscription {
  id: string;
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
  created_at: string;
}

export const RENEWAL_WARNING_DAYS = 30;
export const RENEWAL_URGENT_DAYS = 7;

export const BILLING_CYCLES: { value: BillingCycle; label: string; shortLabel: string; months: number }[] = [
  { value: 'monthly', label: 'Maandelijks', shortLabel: '/mnd', months: 1 },
  { value: 'quarterly', label: 'Per kwartaal', shortLabel: '/kwartaal', months: 3 },
  { value: 'semi_annual', label: 'Halfjaarlijks', shortLabel: '/halfjaar', months: 6 },
  { value: 'yearly', label: 'Jaarlijks', shortLabel: '/jaar', months: 12 },
];

export const NOTICE_PRESETS = [
  { days: 0, label: 'Geen (direct opzegbaar)' },
  { days: 14, label: '14 dagen' },
  { days: 30, label: '1 maand (30d)' },
  { days: 60, label: '2 maanden (60d)' },
  { days: 90, label: '3 maanden (90d)' },
] as const;

export const SUBSCRIPTION_CATEGORIES: { value: SubscriptionCategory; icon: string; label: string; bar: string }[] = [
  { value: 'internet_mobile', icon: '📶', label: 'Internet & GSM', bar: 'bg-sky-500' },
  { value: 'streaming', icon: '🎬', label: 'Streaming & media', bar: 'bg-purple-500' },
  { value: 'insurance', icon: '🛡️', label: 'Verzekeringen', bar: 'bg-indigo-500' },
  { value: 'energy_water', icon: '⚡', label: 'Energie & water', bar: 'bg-amber-500' },
  { value: 'housing', icon: '🏠', label: 'Wonen & huishouden', bar: 'bg-teal-500' },
  { value: 'sport_health', icon: '🏋️', label: 'Sport & gezondheid', bar: 'bg-emerald-500' },
  { value: 'software', icon: '💻', label: 'Software & cloud', bar: 'bg-blue-500' },
  { value: 'mobility', icon: '🚗', label: 'Mobiliteit & auto', bar: 'bg-rose-500' },
  { value: 'other', icon: '📦', label: 'Overige', bar: 'bg-gray-500' },
];

export function categoryMeta(category: SubscriptionCategory) {
  return SUBSCRIPTION_CATEGORIES.find((c) => c.value === category) ?? SUBSCRIPTION_CATEGORIES[SUBSCRIPTION_CATEGORIES.length - 1];
}

export function billingCycleMeta(cycle: BillingCycle) {
  return BILLING_CYCLES.find((c) => c.value === cycle) ?? BILLING_CYCLES[0];
}

export function monthlyAmount(sub: Pick<Subscription, 'amount_eur' | 'billing_cycle'>): number {
  const months = billingCycleMeta(sub.billing_cycle).months;
  return sub.amount_eur / months;
}

export function yearlyAmount(sub: Pick<Subscription, 'amount_eur' | 'billing_cycle'>): number {
  const months = billingCycleMeta(sub.billing_cycle).months;
  return (sub.amount_eur * 12) / months;
}

export function formatEuro(amount: number, digits = 2): string {
  return `€ ${amount.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export type RenewalAlertLevel = 'none' | 'ok' | 'soon' | 'urgent' | 'overdue';

export interface RenewalAlertInfo {
  level: RenewalAlertLevel;
  renewalDate: string | null;
  cancelByDate: string | null;
  daysUntilRenewal: number | null;
  daysUntilCancelBy: number | null;
  label: string;
}

/**
 * Berekent of een abonnement binnen 30 dagen aan zijn opzeg- of verlengdatum zit.
 * Houdt rekening met `notice_days` (uiterste opzegdatum = renewal_date - notice_days).
 */
export function renewalAlertInfo(sub: Subscription, today: string): RenewalAlertInfo {
  if (sub.status !== 'active' || !sub.renewal_date) {
    return {
      level: 'none',
      renewalDate: sub.renewal_date,
      cancelByDate: null,
      daysUntilRenewal: null,
      daysUntilCancelBy: null,
      label: '',
    };
  }

  const noticeDays = Math.max(0, sub.notice_days || 0);
  const cancelByDate = noticeDays > 0 ? addDays(sub.renewal_date, -noticeDays) : sub.renewal_date;
  const daysUntilRenewal = daysBetween(today, sub.renewal_date);
  const daysUntilCancelBy = daysBetween(today, cancelByDate);

  let level: RenewalAlertLevel;
  if (daysUntilCancelBy < 0) level = 'overdue';
  else if (daysUntilCancelBy <= RENEWAL_URGENT_DAYS) level = 'urgent';
  else if (daysUntilCancelBy <= RENEWAL_WARNING_DAYS) level = 'soon';
  else level = 'ok';

  const hasNotice = noticeDays > 0;
  let label: string;
  if (daysUntilRenewal < 0) {
    label = `Verlengdatum voorbij (${formatLongDate(sub.renewal_date)})`;
  } else if (hasNotice && daysUntilCancelBy < 0) {
    label = `Opzegtermijn voorbij · verlengt over ${daysUntilRenewal}d`;
  } else if (daysUntilCancelBy === 0) {
    label = hasNotice ? 'Laatste dag om op te zeggen!' : 'Verlengt vandaag!';
  } else if (daysUntilCancelBy === 1) {
    label = hasNotice ? 'Morgen uiterste opzegdatum' : 'Verlengt morgen';
  } else if (daysUntilCancelBy <= RENEWAL_WARNING_DAYS) {
    label = hasNotice
      ? `Opzeggen binnen ${daysUntilCancelBy} dagen (verlengt ${formatLongDate(sub.renewal_date)})`
      : `Verlengt over ${daysUntilCancelBy} dagen (${formatLongDate(sub.renewal_date)})`;
  } else {
    label = `Verlengt op ${formatLongDate(sub.renewal_date)}`;
  }

  return {
    level,
    renewalDate: sub.renewal_date,
    cancelByDate,
    daysUntilRenewal,
    daysUntilCancelBy,
    label,
  };
}

export function isRenewalAlert(level: RenewalAlertLevel): boolean {
  return level === 'soon' || level === 'urgent' || level === 'overdue';
}

/** Schuift een verlengdatum door naar de volgende contractperiode (bv. +12 maanden bij jaarcontract). */
export function advanceRenewalDate(renewalDate: string, cycle: BillingCycle, today: string): string {
  const months = billingCycleMeta(cycle).months;
  let next = addMonths(renewalDate, months);
  // Als de datum ver in het verleden lag, schuif door tot in de toekomst.
  let guard = 0;
  while (next <= today && guard < 24) {
    next = addMonths(next, months);
    guard++;
  }
  return next;
}

export interface ThirdPartyShare {
  name: string;
  monthly: number;
  yearly: number;
  count: number;
}

export interface CostTotals {
  activeCount: number;
  totalMonthly: number;
  totalYearly: number;
  householdMonthly: number;
  householdYearly: number;
  sharedMonthly: number;
  sharedYearly: number;
  person1DirectMonthly: number;
  person2DirectMonthly: number;
  person1ShareMonthly: number;
  person1ShareYearly: number;
  person2ShareMonthly: number;
  person2ShareYearly: number;
  thirdPartyMonthly: number;
  thirdPartyYearly: number;
  thirdPartyShares: ThirdPartyShare[];
  byCategory: { category: SubscriptionCategory; monthly: number; yearly: number; count: number }[];
}

/** Aantal personen dat meebetaalt aan dit abonnement (1, 2 of 3). */
export function splitCount(sub: Pick<Subscription, 'owner' | 'shared_with'>): number {
  const hasThird = Boolean(sub.shared_with?.trim());
  if (sub.owner === 'shared') return hasThird ? 3 : 2;
  return hasThird ? 2 : 1;
}

/** Berekent maand- en jaartotalen over enkel actieve abonnementen, incl. eerlijke verdeling met eventuele 3e persoon. */
export function computeCostTotals(list: Subscription[]): CostTotals {
  let activeCount = 0;
  let totalMonthly = 0;
  let sharedMonthly = 0;
  let person1DirectMonthly = 0;
  let person2DirectMonthly = 0;
  let p1ShareM = 0;
  let p2ShareM = 0;
  let thirdPartyM = 0;
  const thirdMap = new Map<string, { name: string; monthly: number; count: number }>();
  const catMap = new Map<SubscriptionCategory, { monthly: number; count: number }>();

  for (const sub of list) {
    if (sub.status !== 'active') continue;
    activeCount++;
    const m = monthlyAmount(sub);
    totalMonthly += m;

    const thirdName = sub.shared_with?.trim() || null;
    const parts = splitCount(sub);
    const perPerson = m / parts;

    if (sub.owner === 'shared') {
      sharedMonthly += m;
      p1ShareM += perPerson;
      p2ShareM += perPerson;
    } else if (sub.owner === 'person_1') {
      person1DirectMonthly += perPerson;
      p1ShareM += perPerson;
    } else {
      person2DirectMonthly += perPerson;
      p2ShareM += perPerson;
    }

    if (thirdName) {
      thirdPartyM += perPerson;
      const key = thirdName.toLowerCase();
      const existing = thirdMap.get(key) ?? { name: thirdName, monthly: 0, count: 0 };
      existing.monthly += perPerson;
      existing.count++;
      thirdMap.set(key, existing);
    }

    const entry = catMap.get(sub.category) ?? { monthly: 0, count: 0 };
    entry.monthly += m;
    entry.count++;
    catMap.set(sub.category, entry);
  }

  const round2 = (v: number) => Math.round(v * 100) / 100;
  const householdM = p1ShareM + p2ShareM;

  const thirdPartyShares: ThirdPartyShare[] = Array.from(thirdMap.values())
    .map((v) => ({
      name: v.name,
      monthly: round2(v.monthly),
      yearly: round2(v.monthly * 12),
      count: v.count,
    }))
    .sort((a, b) => b.monthly - a.monthly);

  const byCategory = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      monthly: round2(v.monthly),
      yearly: round2(v.monthly * 12),
      count: v.count,
    }))
    .sort((a, b) => b.monthly - a.monthly);

  return {
    activeCount,
    totalMonthly: round2(totalMonthly),
    totalYearly: round2(totalMonthly * 12),
    householdMonthly: round2(householdM),
    householdYearly: round2(householdM * 12),
    sharedMonthly: round2(sharedMonthly),
    sharedYearly: round2(sharedMonthly * 12),
    person1DirectMonthly: round2(person1DirectMonthly),
    person2DirectMonthly: round2(person2DirectMonthly),
    person1ShareMonthly: round2(p1ShareM),
    person1ShareYearly: round2(p1ShareM * 12),
    person2ShareMonthly: round2(p2ShareM),
    person2ShareYearly: round2(p2ShareM * 12),
    thirdPartyMonthly: round2(thirdPartyM),
    thirdPartyYearly: round2(thirdPartyM * 12),
    thirdPartyShares,
    byCategory,
  };
}

export type SubscriptionSort = 'cost_desc' | 'renewal_asc' | 'name_asc';

export function sortSubscriptions(list: Subscription[], sort: SubscriptionSort, today: string): Subscription[] {
  const copy = [...list];
  if (sort === 'name_asc') {
    return copy.sort((a, b) => a.name.localeCompare(b.name, 'nl-BE'));
  }
  if (sort === 'renewal_asc') {
    return copy.sort((a, b) => {
      const ra = renewalAlertInfo(a, today).cancelByDate;
      const rb = renewalAlertInfo(b, today).cancelByDate;
      if (ra !== rb) {
        if (!ra) return 1;
        if (!rb) return -1;
        return ra.localeCompare(rb);
      }
      return a.name.localeCompare(b.name, 'nl-BE');
    });
  }
  return copy.sort((a, b) => monthlyAmount(b) - monthlyAmount(a) || a.name.localeCompare(b.name, 'nl-BE'));
}

export function matchesSubscriptionSearch(sub: Subscription, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const cat = categoryMeta(sub.category).label.toLowerCase();
  return (
    sub.name.toLowerCase().includes(q) ||
    (sub.provider ?? '').toLowerCase().includes(q) ||
    (sub.shared_with ?? '').toLowerCase().includes(q) ||
    (sub.notes ?? '').toLowerCase().includes(q) ||
    cat.includes(q)
  );
}
