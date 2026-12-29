'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Restaurant, RestaurantDish } from '@/lib/restaurants/shared';
import type { RestaurantInput, VisitInput } from '@/lib/restaurants/validate';
import {
  apiCreateVisit,
  apiDeleteRestaurant,
  apiDeleteVisit,
  apiUpdateRestaurant,
  apiUpdateVisit,
} from '@/lib/restaurants/client';

export function useRestaurant(id: string) {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/restaurants/${id}`, { cache: 'no-store' });
        if (cancelled) return;
        if (res.status === 404) {
          setNotFound(true);
        } else if (res.ok) {
          setRestaurant((await res.json()) as Restaurant);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const updateRestaurant = useCallback(
    async (patch: Partial<RestaurantInput>): Promise<string | null> => {
      const res = await apiUpdateRestaurant(id, patch);
      if (res.data) {
        setRestaurant(res.data);
        return null;
      }
      return res.error ?? 'Opslaan mislukt';
    },
    [id],
  );

  const deleteRestaurant = useCallback(async (): Promise<string | null> => {
    return apiDeleteRestaurant(id);
  }, [id]);

  const addVisit = useCallback(
    async (input: VisitInput): Promise<string | null> => {
      const res = await apiCreateVisit(id, input);
      if (res.data) {
        setRestaurant(res.data);
        return null;
      }
      return res.error ?? 'Bezoek opslaan mislukt';
    },
    [id],
  );

  const updateVisit = useCallback(
    async (
      visitId: string,
      patch: { visit_date?: string; notes?: string | null; dishes?: RestaurantDish[] },
    ): Promise<string | null> => {
      const res = await apiUpdateVisit(id, visitId, patch);
      if (res.data) {
        setRestaurant(res.data);
        return null;
      }
      return res.error ?? 'Bezoek bijwerken mislukt';
    },
    [id],
  );

  const deleteVisit = useCallback(
    async (visitId: string): Promise<string | null> => {
      const res = await apiDeleteVisit(id, visitId);
      if (res.data) {
        setRestaurant(res.data);
        return null;
      }
      return res.error ?? 'Bezoek verwijderen mislukt';
    },
    [id],
  );

  return {
    restaurant,
    loading,
    notFound,
    updateRestaurant,
    deleteRestaurant,
    addVisit,
    updateVisit,
    deleteVisit,
  };
}
