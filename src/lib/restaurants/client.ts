'use client';

import type { Restaurant, RestaurantDish } from './shared';
import type { RestaurantInput, VisitInput } from './validate';

export type RestaurantNames = { person1: string; person2: string };

const NAMES_STORAGE_KEY = 'restaurants:person-names';
export const DEFAULT_RESTAURANT_NAMES: RestaurantNames = { person1: 'Jasper', person2: 'Marjolein' };

export function readRestaurantNames(): RestaurantNames {
  if (typeof window === 'undefined') return DEFAULT_RESTAURANT_NAMES;
  try {
    const raw = window.localStorage.getItem(NAMES_STORAGE_KEY);
    if (!raw) return DEFAULT_RESTAURANT_NAMES;
    const parsed = JSON.parse(raw) as Partial<RestaurantNames>;
    const rawP2 = parsed.person2?.trim();
    return {
      person1: parsed.person1?.trim() || DEFAULT_RESTAURANT_NAMES.person1,
      person2: !rawP2 || rawP2 === 'Partner' ? DEFAULT_RESTAURANT_NAMES.person2 : rawP2,
    };
  } catch {
    return DEFAULT_RESTAURANT_NAMES;
  }
}

export function saveRestaurantNames(names: RestaurantNames): RestaurantNames {
  const clean: RestaurantNames = {
    person1: names.person1.trim() || DEFAULT_RESTAURANT_NAMES.person1,
    person2: names.person2.trim() || DEFAULT_RESTAURANT_NAMES.person2,
  };
  try {
    window.localStorage.setItem(NAMES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // negeer storage-fout
  }
  return clean;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

export async function uploadRestaurantPhoto(file: File): Promise<{ url?: string; error?: string }> {
  const form = new FormData();
  form.append('file', file);
  try {
    const res = await fetch('/api/restaurant-files', { method: 'POST', body: form });
    if (!res.ok) return { error: await readError(res, 'Foto uploaden mislukt') };
    const body = (await res.json()) as { url: string };
    return { url: body.url };
  } catch {
    return { error: 'Geen verbinding tijdens uploaden' };
  }
}

export async function apiCreateRestaurant(
  input: RestaurantInput,
): Promise<{ data?: Restaurant; error?: string }> {
  try {
    const res = await fetch('/api/restaurants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Restaurant opslaan mislukt') };
    return { data: (await res.json()) as Restaurant };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateRestaurant(
  id: string,
  patch: Partial<RestaurantInput>,
): Promise<{ data?: Restaurant; error?: string }> {
  try {
    const res = await fetch(`/api/restaurants/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Restaurant bijwerken mislukt') };
    return { data: (await res.json()) as Restaurant };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteRestaurant(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/restaurants/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Restaurant verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}

export async function apiCreateVisit(
  restaurantId: string,
  input: VisitInput,
): Promise<{ data?: Restaurant; error?: string }> {
  try {
    const res = await fetch(`/api/restaurants/${restaurantId}/visits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Bezoek opslaan mislukt') };
    return { data: (await res.json()) as Restaurant };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateVisit(
  restaurantId: string,
  visitId: string,
  patch: { visit_date?: string; notes?: string | null; dishes?: RestaurantDish[] },
): Promise<{ data?: Restaurant; error?: string }> {
  try {
    const res = await fetch(`/api/restaurants/${restaurantId}/visits/${visitId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Bezoek bijwerken mislukt') };
    return { data: (await res.json()) as Restaurant };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteVisit(
  restaurantId: string,
  visitId: string,
): Promise<{ data?: Restaurant; error?: string }> {
  try {
    const res = await fetch(`/api/restaurants/${restaurantId}/visits/${visitId}`, { method: 'DELETE' });
    if (!res.ok) return { error: await readError(res, 'Bezoek verwijderen mislukt') };
    return { data: (await res.json()) as Restaurant };
  } catch {
    return { error: 'Geen verbinding' };
  }
}
