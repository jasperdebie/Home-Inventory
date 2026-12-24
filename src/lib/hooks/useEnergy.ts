'use client';

import { useCallback, useEffect, useState } from 'react';
import type { EnergySnapshot } from '@/lib/energy/shared';

const ACTIVE_INTERVAL_MS = 15 * 1000;
const IDLE_INTERVAL_MS = 5 * 60 * 1000;

// Ververst snel zolang het Energie-scherm zichtbaar is, anders traag.
export function useEnergy(active: boolean) {
  const [data, setData] = useState<EnergySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    try {
      const res = await fetch('/api/energy', { cache: 'no-store' });
      const body = await res.json();
      if (res.ok) {
        setData(body);
        setError(null);
      } else {
        setError(body.error ?? 'Energiegegevens niet beschikbaar');
      }
    } catch {
      setError('Geen verbinding');
    }
  }, []);

  useEffect(() => {
    refetch();
    const timer = setInterval(refetch, active ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [active, refetch]);

  return { data, error };
}
