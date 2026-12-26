'use client';

import { useCallback, useEffect, useState } from 'react';
import type { EnergyHistorySnapshot } from '@/lib/energy/shared';

const REFRESH_MS = 5 * 60 * 1000;

export function useEnergyHistory(enabled = true) {
  const [data, setData] = useState<EnergyHistorySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/energy/history', { cache: 'no-store' });
      const body = (await res.json()) as EnergyHistorySnapshot & { error?: string };
      if (!res.ok) {
        setError(body.error ?? 'Historiek niet beschikbaar');
      } else {
        setData(body);
        setError(null);
      }
    } catch {
      setError('Geen verbinding met de server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void fetchHistory();
    const id = setInterval(() => void fetchHistory(), REFRESH_MS);
    return () => clearInterval(id);
  }, [enabled, fetchHistory]);

  return { data, error, loading, refetch: fetchHistory };
}
