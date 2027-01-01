import type { Spirit, SpiritInput } from '@/lib/spirits/shared';

async function jsonOrThrow<T>(res: Response, fallbackError: string): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as { error?: string }).error ?? fallbackError);
  }
  return body as T;
}

export async function fetchSpirits(): Promise<Spirit[]> {
  const res = await fetch('/api/spirits', { cache: 'no-store' });
  return jsonOrThrow<Spirit[]>(res, 'Flessen laden mislukt');
}

export async function createSpirit(input: SpiritInput): Promise<Spirit> {
  const res = await fetch('/api/spirits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return jsonOrThrow<Spirit>(res, 'Fles opslaan mislukt');
}

export async function updateSpirit(id: string, patch: Partial<SpiritInput>): Promise<Spirit> {
  const res = await fetch(`/api/spirits/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return jsonOrThrow<Spirit>(res, 'Fles bijwerken mislukt');
}

export async function deleteSpirit(id: string): Promise<void> {
  const res = await fetch(`/api/spirits/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await jsonOrThrow<{ ok: boolean }>(res, 'Fles verwijderen mislukt');
}

export async function uploadSpiritPhoto(file: File): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/spirit-files', {
    method: 'POST',
    body: fd,
  });
  const data = await jsonOrThrow<{ url: string }>(res, 'Foto uploaden mislukt');
  return data.url;
}
