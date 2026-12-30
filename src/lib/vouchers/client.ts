'use client';

import type { Voucher, VoucherFile } from './shared';
import type { VoucherInput } from './validate';

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

export async function uploadVoucherFile(file: File): Promise<{ file?: VoucherFile; error?: string }> {
  const form = new FormData();
  form.append('file', file);
  try {
    const res = await fetch('/api/voucher-files', { method: 'POST', body: form });
    if (!res.ok) return { error: await readError(res, 'Bestand uploaden mislukt') };
    const body = (await res.json()) as VoucherFile;
    return { file: body };
  } catch {
    return { error: 'Geen verbinding tijdens uploaden' };
  }
}

export async function apiFetchVouchers(): Promise<{ data?: Voucher[]; error?: string }> {
  try {
    const res = await fetch('/api/vouchers', { cache: 'no-store' });
    if (!res.ok) return { error: await readError(res, 'Kadobonnen laden mislukt') };
    return { data: (await res.json()) as Voucher[] };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiCreateVoucher(input: VoucherInput): Promise<{ data?: Voucher; error?: string }> {
  try {
    const res = await fetch('/api/vouchers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Kadobon opslaan mislukt') };
    return { data: (await res.json()) as Voucher };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateVoucher(
  id: string,
  patch: Partial<VoucherInput>,
): Promise<{ data?: Voucher; error?: string }> {
  try {
    const res = await fetch(`/api/vouchers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Kadobon bijwerken mislukt') };
    return { data: (await res.json()) as Voucher };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteVoucher(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/vouchers/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Kadobon verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}
