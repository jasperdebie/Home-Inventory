// Gedeelde types en pure logica voor de module "Kadobonnen".
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.
import { daysBetween, formatLongDate, isDateKey, todayKey } from '../tasks/shared.ts';

export { formatLongDate, isDateKey, todayKey };

export type VoucherOwner = 'shared' | 'person_1' | 'person_2';
export type VoucherStatus = 'active' | 'used' | 'expired';
export type VoucherFileKind = 'image' | 'pdf';

export interface VoucherFile {
  url: string;
  kind: VoucherFileKind;
}

export interface Voucher {
  id: string;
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
  created_at: string;
}

export const VOUCHER_DRIVE_FOLDER_ENV = 'GOOGLE_DRIVE_VOUCHERS_FOLDER_ID';
export const VOUCHER_DRIVE_URL_PREFIX = '/api/voucher-files/';
export const VOUCHER_DRIVE_FILE_PATTERN = /^([A-Za-z0-9_-]{10,100})\.(webp|pdf)$/;
export const VOUCHER_WARNING_DAYS = 30;
export const VOUCHER_URGENT_DAYS = 7;
export const MAX_VOUCHER_FILES = 5;

export function voucherFileKindFromUrl(url: unknown): VoucherFileKind | null {
  if (typeof url !== 'string' || !url.startsWith(VOUCHER_DRIVE_URL_PREFIX)) return null;
  const match = VOUCHER_DRIVE_FILE_PATTERN.exec(url.slice(VOUCHER_DRIVE_URL_PREFIX.length));
  if (!match) return null;
  return match[2] === 'pdf' ? 'pdf' : 'image';
}

export function extractVoucherDriveFileId(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(VOUCHER_DRIVE_URL_PREFIX)) return null;
  const match = VOUCHER_DRIVE_FILE_PATTERN.exec(url.slice(VOUCHER_DRIVE_URL_PREFIX.length));
  return match ? match[1] : null;
}

export function formatEuro(amount: number | null | undefined, digits = 2): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '–';
  return `€ ${amount.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export type VoucherExpiryLevel = 'none' | 'ok' | 'soon' | 'urgent' | 'overdue';

export interface VoucherExpiryInfo {
  level: VoucherExpiryLevel;
  daysLeft: number | null;
  label: string;
}

/** Berekent of een actieve kadobon binnen 30 dagen vervalt (of al verlopen is). */
export function voucherExpiryInfo(voucher: Pick<Voucher, 'status' | 'expires_at'>, today: string): VoucherExpiryInfo {
  if (voucher.status !== 'active' || !voucher.expires_at) {
    return { level: 'none', daysLeft: null, label: '' };
  }
  const days = daysBetween(today, voucher.expires_at);
  if (days < 0) {
    const abs = Math.abs(days);
    return {
      level: 'overdue',
      daysLeft: days,
      label: abs === 1 ? 'Gisteren verlopen!' : `${abs} dagen geleden verlopen!`,
    };
  }
  if (days === 0) return { level: 'urgent', daysLeft: 0, label: 'Vervalt vandaag!' };
  if (days === 1) return { level: 'urgent', daysLeft: 1, label: 'Vervalt morgen!' };
  if (days <= VOUCHER_URGENT_DAYS) {
    return { level: 'urgent', daysLeft: days, label: `Vervalt over ${days} dagen (${formatLongDate(voucher.expires_at)})` };
  }
  if (days <= VOUCHER_WARNING_DAYS) {
    return { level: 'soon', daysLeft: days, label: `Vervalt over ${days} dagen (${formatLongDate(voucher.expires_at)})` };
  }
  return { level: 'ok', daysLeft: days, label: `Geldig t.e.m. ${formatLongDate(voucher.expires_at)}` };
}

export function isVoucherAlert(level: VoucherExpiryLevel): boolean {
  return level === 'soon' || level === 'urgent' || level === 'overdue';
}

export interface VoucherTotals {
  activeCount: number;
  expiringCount: number;
  totalRemainingEur: number;
  sharedRemainingEur: number;
  person1RemainingEur: number;
  person2RemainingEur: number;
}

export function computeVoucherTotals(vouchers: Voucher[], today: string): VoucherTotals {
  let activeCount = 0;
  let expiringCount = 0;
  let total = 0;
  let shared = 0;
  let p1 = 0;
  let p2 = 0;

  for (const v of vouchers) {
    if (v.status !== 'active') continue;
    activeCount++;
    if (isVoucherAlert(voucherExpiryInfo(v, today).level)) expiringCount++;
    const rem = typeof v.remaining_amount_eur === 'number' && Number.isFinite(v.remaining_amount_eur)
      ? v.remaining_amount_eur
      : 0;
    total += rem;
    if (v.owner === 'shared') shared += rem;
    else if (v.owner === 'person_1') p1 += rem;
    else p2 += rem;
  }

  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    activeCount,
    expiringCount,
    totalRemainingEur: r2(total),
    sharedRemainingEur: r2(shared),
    person1RemainingEur: r2(p1),
    person2RemainingEur: r2(p2),
  };
}

/** Berekent nieuw restbedrag en status na het deels (of volledig) afboeken van een bedrag. */
export function applyVoucherSpend(
  remainingEur: number,
  spentEur: number,
): { remaining_amount_eur: number; status: VoucherStatus } {
  const next = Math.max(0, Math.round((remainingEur - spentEur) * 100) / 100);
  return {
    remaining_amount_eur: next,
    status: next <= 0 ? 'used' : 'active',
  };
}

export type VoucherSort = 'expiry_asc' | 'amount_desc' | 'store_asc';

export function sortVouchers(list: Voucher[], sort: VoucherSort): Voucher[] {
  const copy = [...list];
  if (sort === 'store_asc') {
    return copy.sort((a, b) => a.store.localeCompare(b.store, 'nl-BE'));
  }
  if (sort === 'amount_desc') {
    return copy.sort(
      (a, b) => (b.remaining_amount_eur ?? -1) - (a.remaining_amount_eur ?? -1) || a.store.localeCompare(b.store, 'nl-BE'),
    );
  }
  // expiry_asc: snelst vervallende bonnen eerst; zonder vervaldatum achteraan.
  return copy.sort((a, b) => {
    if (a.expires_at !== b.expires_at) {
      if (!a.expires_at) return 1;
      if (!b.expires_at) return -1;
      return a.expires_at.localeCompare(b.expires_at);
    }
    return a.store.localeCompare(b.store, 'nl-BE');
  });
}

export function matchesVoucherSearch(v: Voucher, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    v.store.toLowerCase().includes(q) ||
    (v.title ?? '').toLowerCase().includes(q) ||
    (v.code ?? '').toLowerCase().includes(q) ||
    (v.received_from ?? '').toLowerCase().includes(q) ||
    (v.notes ?? '').toLowerCase().includes(q)
  );
}
