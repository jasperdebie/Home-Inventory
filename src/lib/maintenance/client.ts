'use client';

import type { HouseProject, MaintenanceHome, MaintenanceItem, MaintenanceSnapshot } from './shared';
import type { HouseProjectInput, MaintenanceHomeInput, MaintenanceItemInput, MaintenanceLogInput } from './validate';

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

export async function uploadMaintenancePhoto(file: File): Promise<{ url?: string; error?: string }> {
  const form = new FormData();
  form.append('file', file);
  try {
    const res = await fetch('/api/maintenance-files', { method: 'POST', body: form });
    if (!res.ok) return { error: await readError(res, 'Foto uploaden mislukt') };
    const body = (await res.json()) as { url: string };
    return { url: body.url };
  } catch {
    return { error: 'Geen verbinding tijdens uploaden' };
  }
}

export async function apiFetchMaintenance(): Promise<{ data?: MaintenanceSnapshot; error?: string }> {
  try {
    const res = await fetch('/api/maintenance', { cache: 'no-store' });
    if (!res.ok) return { error: await readError(res, 'Woningonderhoud laden mislukt') };
    return { data: (await res.json()) as MaintenanceSnapshot };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiCreateMaintenanceHome(
  input: MaintenanceHomeInput,
): Promise<{ data?: MaintenanceHome; error?: string }> {
  try {
    const res = await fetch('/api/maintenance/homes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Woning opslaan mislukt') };
    return { data: (await res.json()) as MaintenanceHome };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateMaintenanceHome(
  id: string,
  input: MaintenanceHomeInput,
): Promise<{ data?: MaintenanceHome; error?: string }> {
  try {
    const res = await fetch(`/api/maintenance/homes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Woning bijwerken mislukt') };
    return { data: (await res.json()) as MaintenanceHome };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteMaintenanceHome(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/maintenance/homes/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Woning verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}

export async function apiCreateMaintenanceItem(
  input: MaintenanceItemInput,
): Promise<{ data?: MaintenanceItem; error?: string }> {
  try {
    const res = await fetch('/api/maintenance/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Onderhoud opslaan mislukt') };
    return { data: (await res.json()) as MaintenanceItem };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateMaintenanceItem(
  id: string,
  patch: Partial<MaintenanceItemInput>,
): Promise<{ data?: MaintenanceItem; error?: string }> {
  try {
    const res = await fetch(`/api/maintenance/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Onderhoud bijwerken mislukt') };
    return { data: (await res.json()) as MaintenanceItem };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteMaintenanceItem(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/maintenance/items/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Onderhoud verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}

export async function apiAddMaintenanceLog(
  itemId: string,
  input: MaintenanceLogInput,
): Promise<{ data?: MaintenanceItem; error?: string }> {
  try {
    const res = await fetch(`/api/maintenance/items/${itemId}/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Onderhoudsbeurt opslaan mislukt') };
    return { data: (await res.json()) as MaintenanceItem };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteMaintenanceLog(
  itemId: string,
  logId: string,
): Promise<{ data?: MaintenanceItem; error?: string }> {
  try {
    const res = await fetch(`/api/maintenance/items/${itemId}/logs/${logId}`, { method: 'DELETE' });
    if (!res.ok) return { error: await readError(res, 'Logboekitem verwijderen mislukt') };
    return { data: (await res.json()) as MaintenanceItem };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiCreateHouseProject(
  input: HouseProjectInput,
): Promise<{ data?: HouseProject; error?: string }> {
  try {
    const res = await fetch('/api/maintenance/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Klusje opslaan mislukt') };
    return { data: (await res.json()) as HouseProject };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateHouseProject(
  id: string,
  patch: Partial<HouseProjectInput>,
): Promise<{ data?: HouseProject; error?: string }> {
  try {
    const res = await fetch(`/api/maintenance/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Klusje bijwerken mislukt') };
    return { data: (await res.json()) as HouseProject };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteHouseProject(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/maintenance/projects/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Klusje verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}
