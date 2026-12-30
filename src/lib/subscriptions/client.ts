'use client';

import type { Subscription } from './shared';
import type { SubscriptionInput } from './validate';

export type SubscriptionNames = { person1: string; person2: string };

const NAMES_STORAGE_KEY = 'subscriptions:person-names';
export const DEFAULT_SUBSCRIPTION_NAMES: SubscriptionNames = { person1: 'Jasper', person2: 'Marjolein' };

export function readSubscriptionNames(): SubscriptionNames {
  if (typeof window === 'undefined') return DEFAULT_SUBSCRIPTION_NAMES;
  try {
    const raw = window.localStorage.getItem(NAMES_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBSCRIPTION_NAMES;
    const parsed = JSON.parse(raw) as Partial<SubscriptionNames>;
    const rawP2 = parsed.person2?.trim();
    return {
      person1: parsed.person1?.trim() || DEFAULT_SUBSCRIPTION_NAMES.person1,
      person2: !rawP2 || rawP2 === 'Partner' ? DEFAULT_SUBSCRIPTION_NAMES.person2 : rawP2,
    };
  } catch {
    return DEFAULT_SUBSCRIPTION_NAMES;
  }
}

export function saveSubscriptionNames(names: SubscriptionNames): SubscriptionNames {
  const clean: SubscriptionNames = {
    person1: names.person1.trim() || DEFAULT_SUBSCRIPTION_NAMES.person1,
    person2: names.person2.trim() || DEFAULT_SUBSCRIPTION_NAMES.person2,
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

export async function apiCreateSubscription(
  input: SubscriptionInput,
): Promise<{ data?: Subscription; error?: string }> {
  try {
    const res = await fetch('/api/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { error: await readError(res, 'Abonnement opslaan mislukt') };
    return { data: (await res.json()) as Subscription };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiUpdateSubscription(
  id: string,
  patch: Partial<SubscriptionInput>,
): Promise<{ data?: Subscription; error?: string }> {
  try {
    const res = await fetch(`/api/subscriptions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return { error: await readError(res, 'Abonnement bijwerken mislukt') };
    return { data: (await res.json()) as Subscription };
  } catch {
    return { error: 'Geen verbinding' };
  }
}

export async function apiDeleteSubscription(id: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/subscriptions/${id}`, { method: 'DELETE' });
    if (!res.ok) return await readError(res, 'Abonnement verwijderen mislukt');
    return null;
  } catch {
    return 'Geen verbinding';
  }
}
