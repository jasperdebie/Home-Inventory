import type { InvoiceFile } from '@/lib/invoices/shared';
import type { InvoiceInput } from '@/lib/invoices/validate';

export type InvoicePatch = Partial<InvoiceInput>;

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => null);
    return data && typeof data.error === 'string' ? data.error : 'Er ging iets mis';
  } catch {
    return 'Geen verbinding met de server';
  }
}

/** Uploadt een foto of PDF van een factuur. */
async function upload(file: File): Promise<{ file: InvoiceFile } | { error: string }> {
  const body = new FormData();
  body.append('file', file);
  body.append('profile', 'document');
  try {
    const res = await fetch('/api/uploads', { method: 'POST', body });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || typeof data.url !== 'string') {
      return { error: data && typeof data.error === 'string' ? data.error : `Uploaden van ${file.name} mislukt` };
    }
    return { file: { url: data.url, kind: data.kind === 'pdf' ? 'pdf' : 'image' } };
  } catch {
    return { error: 'Geen verbinding met de server' };
  }
}

async function stores(): Promise<string[]> {
  try {
    const res = await fetch('/api/invoices/stores');
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

export const invoicesApi = {
  create: (input: InvoiceInput) => send('/api/invoices', 'POST', input),
  update: (id: string, patch: InvoicePatch) => send(`/api/invoices/${id}`, 'PATCH', patch),
  remove: (id: string) => send(`/api/invoices/${id}`, 'DELETE'),
  upload,
  stores,
};
