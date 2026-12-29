'use client';

import { useCallback, useEffect, useState } from 'react';
import type { WasteSettings, WasteSnapshot } from '@/lib/waste/shared';

async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export function useWaste() {
  const [waste, setWaste] = useState<WasteSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    try {
      const res = await fetch('/api/waste', { cache: 'no-store' });
      if (res.ok) setWaste(await res.json());
    } catch {
      /* netwerkfout */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/waste', { cache: 'no-store' });
        if (!cancelled && res.ok) setWaste(await res.json());
      } catch {
        /* netwerkfout */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const acknowledge = useCallback(
    async (date: string, fractionId: string, acknowledged = true): Promise<string | null> => {
      try {
        const res = await fetch('/api/waste/acknowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, fractionId, acknowledged }),
        });
        if (!res.ok) return await errorMessage(res, 'Status opslaan mislukt');
        await refetch();
        return null;
      } catch {
        return 'Netwerkfout bij opslaan';
      }
    },
    [refetch],
  );

  const saveSettings = useCallback(
    async (settings: WasteSettings): Promise<string | null> => {
      try {
        const res = await fetch('/api/waste/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(settings),
        });
        if (!res.ok) return await errorMessage(res, 'Adres opslaan mislukt');
        await refetch();
        return null;
      } catch {
        return 'Netwerkfout bij opslaan';
      }
    },
    [refetch],
  );

  const clearSettings = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/waste/settings', { method: 'DELETE' });
      if (!res.ok) return await errorMessage(res, 'Instellingen verwijderen mislukt');
      await refetch();
      return null;
    } catch {
      return 'Netwerkfout bij verwijderen';
    }
  }, [refetch]);

  return { waste, loading, refetch, acknowledge, saveSettings, clearSettings };
}
