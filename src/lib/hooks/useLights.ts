'use client';

import { useCallback, useEffect, useState } from 'react';
import type { LightsSnapshot } from '@/lib/lights/shared';

const ACTIVE_INTERVAL_MS = 10 * 1000;
const IDLE_INTERVAL_MS = 60 * 1000;

async function fetchLights(): Promise<{ data: LightsSnapshot | null; error: string | null }> {
  try {
    const res = await fetch('/api/lights', { cache: 'no-store' });
    const body = await res.json();
    if (res.ok) return { data: body as LightsSnapshot, error: null };
    return { data: null, error: body.error ?? 'Lichten niet beschikbaar' };
  } catch {
    return { data: null, error: 'Geen verbinding' };
  }
}

export function useLights(active = true) {
  const [data, setData] = useState<LightsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    const res = await fetchLights();
    if (res.data) setData(res.data);
    setError(res.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const res = await fetchLights();
      if (cancelled) return;
      if (res.data) setData(res.data);
      setError(res.error);
      setLoading(false);
    };
    void load();
    const timer = setInterval(() => void load(), active ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);

  const sendCommand = useCallback(
    async (
      key: string,
      payload: Record<string, unknown>,
    ): Promise<string | null> => {
      setBusyKey(key);
      try {
        const res = await fetch('/api/lights', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          return (body as { error?: string }).error ?? 'Licht schakelen mislukt';
        }
        setData(body as LightsSnapshot);
        setError(null);
        return null;
      } catch {
        return 'Geen verbinding';
      } finally {
        setBusyKey(null);
      }
    },
    [],
  );

  const toggleLight = useCallback(
    (entityId: string, on: boolean) => sendCommand(entityId, { entityId, on }),
    [sendCommand],
  );

  const setLight = useCallback(
    (
      entityId: string,
      opts: { brightnessPct?: number; kelvin?: number; rgb?: [number, number, number] },
    ) => sendCommand(entityId, { entityId, on: true, ...opts }),
    [sendCommand],
  );

  const activateScene = useCallback(
    (entityId: string) => sendCommand(entityId, { action: 'scene', entityId }),
    [sendCommand],
  );

  const turnAllOff = useCallback(
    () => sendCommand('all_off', { action: 'all_off' }),
    [sendCommand],
  );

  return {
    data,
    error,
    loading,
    busyKey,
    refetch,
    toggleLight,
    setLight,
    activateScene,
    turnAllOff,
  };
}
