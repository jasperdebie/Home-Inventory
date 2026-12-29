'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Restaurant } from '@/lib/restaurants/shared';
import type { RestaurantInput } from '@/lib/restaurants/validate';
import { apiCreateRestaurant } from '@/lib/restaurants/client';

export function useRestaurants() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/restaurants', { cache: 'no-store' });
      if (!res.ok) {
        setLoadError(true);
      } else {
        setRestaurants((await res.json()) as Restaurant[]);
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

  const createRestaurant = useCallback(async (input: RestaurantInput) => {
    const res = await apiCreateRestaurant(input);
    if (res.data) {
      setRestaurants((prev) => [res.data!, ...prev]);
      return { data: res.data, error: null };
    }
    return { data: null, error: res.error ?? 'Opslaan mislukt' };
  }, []);

  return { restaurants, loading, loadError, reload, createRestaurant };
}
