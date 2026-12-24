'use client';

import { useCallback, useEffect, useState } from 'react';
import type { EnergySnapshot } from '@/lib/energy/shared';

const ACTIVE_INTERVAL_MS = 15 * 1000;
const IDLE_INTERVAL_MS = 5 * 60 * 1000;

async function fetchEnergySnapshot(): Promise<{ data: EnergySnapshot | null; error: string | null }> {
  try {
    const res = await fetch('/api/energy', { cache: 'no-store' });
    const body = await res.json();
    if (res.ok) return { data: body, error: null };
    return { data: null, error: body.error ?? 'Energiegegevens niet beschikbaar' };
  } catch {
    return { data: null, error: 'Geen verbinding' };
  }
}

// Ververst snel zolang het Energie-scherm zichtbaar is, anders traag.
export function useEnergy(active: boolean) {
  const [data, setData] = useState<EnergySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refetch = useCallback(async () => {
    setRefreshing(true);
    const result = await fetchEnergySnapshot();
    if (result.data) setData(result.data);
    setError(result.error);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = await fetchEnergySnapshot();
      if (cancelled) return;
      if (result.data) setData(result.data);
      setError(result.error);
      setLoading(false);
    };
    void load();
    const timer = setInterval(() => void load(), active ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);

  return { data, error, loading, refreshing, refetch };
}
