'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BikeRide } from '@/lib/bike-rides/shared';
import type { BikeRideInput } from '@/lib/bike-rides/validate';
import {
  apiCreateBikeRide,
  apiDeleteBikeRide,
  apiFetchBikeRides,
  apiUpdateBikeRide,
} from '@/lib/bike-rides/client';

export function useBikeRides() {
  const [rides, setRides] = useState<BikeRide[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const reload = useCallback(async () => {
    const res = await apiFetchBikeRides();
    if (res.data) {
      setRides(res.data);
      setLoadError(false);
    } else {
      setLoadError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createRide = useCallback(async (input: BikeRideInput): Promise<string | null> => {
    const res = await apiCreateBikeRide(input);
    if (res.data) {
      setRides((prev) => [res.data!, ...prev]);
      return null;
    }
    return res.error ?? 'Opslaan mislukt';
  }, []);

  const updateRide = useCallback(async (id: string, patch: Partial<BikeRideInput>): Promise<string | null> => {
    const res = await apiUpdateBikeRide(id, patch);
    if (res.data) {
      setRides((prev) => prev.map((r) => (r.id === id ? res.data! : r)));
      return null;
    }
    return res.error ?? 'Bijwerken mislukt';
  }, []);

  const deleteRide = useCallback(async (id: string): Promise<string | null> => {
    const err = await apiDeleteBikeRide(id);
    if (!err) setRides((prev) => prev.filter((r) => r.id !== id));
    return err;
  }, []);

  return { rides, loading, loadError, reload, createRide, updateRide, deleteRide };
}
