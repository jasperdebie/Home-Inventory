'use client';

import { useCallback, useEffect, useState } from 'react';
import type { GarminSnapshot } from '@/lib/garmin/shared';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

async function fetchGarminSnapshot(fresh = false): Promise<{ data: GarminSnapshot | null; error: string | null }> {
  try {
    const res = await fetch(fresh ? '/api/garmin?fresh=1' : '/api/garmin', { cache: 'no-store' });
    const body = await res.json();
    if (res.ok) return { data: body, error: null };
    return { data: null, error: body.error ?? 'Garmin-gegevens niet beschikbaar' };
  } catch {
    return { data: null, error: 'Geen verbinding' };
  }
}

export function useGarmin() {
  const [data, setData] = useState<GarminSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refetch = useCallback(async () => {
    setRefreshing(true);
    const result = await fetchGarminSnapshot(true);
    if (result.data) setData(result.data);
    setError(result.error);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = await fetchGarminSnapshot(false);
      if (cancelled) return;
      if (result.data) setData(result.data);
      setError(result.error);
      setLoading(false);
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return { data, error, loading, refreshing, refetch };
}
