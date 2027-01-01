'use client';

import type { BikeRide } from './shared';
import type { BikeRideInput } from './validate';

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

export async function apiFetchBikeRides(): Promise<{ data?: BikeRide[]; error?: string }> {
  try {
    const res = await fetch('/api/bike-rides', { cache: 'no-store' });
    if (!res.ok) return { error: await readError(res, 'Ritten laden mislukt') };
    return { data: (await res.json()) as BikeRide[] };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiCreateBikeRide(input: BikeRideInput): Promise<{ data?: BikeRide; error?: string }> {
  try {
    const res = await fetch('/api/bike-rides', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Rit opslaan mislukt') };
    return { data: (await res.json()) as BikeRide };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateBikeRide(
  id: string,
  patch: Partial<BikeRideInput>,
): Promise<{ data?: BikeRide; error?: string }> {
  try {
    const res = await fetch(`/api/bike-rides/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Rit bijwerken mislukt') };
    return { data: (await res.json()) as BikeRide };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteBikeRide(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/bike-rides/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Rit verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}
