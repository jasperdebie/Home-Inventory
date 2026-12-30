'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Subscription } from '@/lib/subscriptions/shared';
import type { SubscriptionInput } from '@/lib/subscriptions/validate';
import {
  apiCreateSubscription,
  apiDeleteSubscription,
  apiUpdateSubscription,
} from '@/lib/subscriptions/client';

export function useSubscriptions() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/subscriptions', { cache: 'no-store' });
      if (!res.ok) {
        setLoadError(true);
      } else {
        setSubscriptions((await res.json()) as Subscription[]);
        setLoadError(false);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createSubscription = useCallback(async (input: SubscriptionInput): Promise<string | null> => {
    const res = await apiCreateSubscription(input);
    if (res.data) {
      setSubscriptions((prev) => [res.data!, ...prev]);
      return null;
    }
    return res.error ?? 'Opslaan mislukt';
  }, []);

  const updateSubscription = useCallback(
    async (id: string, patch: Partial<SubscriptionInput>): Promise<string | null> => {
      const res = await apiUpdateSubscription(id, patch);
      if (res.data) {
        setSubscriptions((prev) => prev.map((s) => (s.id === id ? res.data! : s)));
        return null;
      }
      return res.error ?? 'Bijwerken mislukt';
    },
    [],
  );

  const deleteSubscription = useCallback(async (id: string): Promise<string | null> => {
    const err = await apiDeleteSubscription(id);
    if (!err) {
      setSubscriptions((prev) => prev.filter((s) => s.id !== id));
    }
    return err;
  }, []);

  return {
    subscriptions,
    loading,
    loadError,
    reload,
    createSubscription,
    updateSubscription,
    deleteSubscription,
  };
}
