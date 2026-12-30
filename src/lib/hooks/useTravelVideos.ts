'use client';

import { useCallback, useEffect, useState } from 'react';
import type { TravelVideosSnapshot } from '@/lib/travel-videos/shared';
import type { TravelVideoMetaInput } from '@/lib/travel-videos/validate';

async function fetchSnapshot(fresh = false): Promise<{ data: TravelVideosSnapshot | null; error: string | null }> {
  try {
    const res = await fetch(fresh ? '/api/travel-videos?fresh=1' : '/api/travel-videos', { cache: 'no-store' });
    const body = await res.json();
    if (res.ok) return { data: body as TravelVideosSnapshot, error: null };
    return { data: null, error: body.error ?? 'Reisfilmpjes laden mislukt' };
  } catch {
    return { data: null, error: 'Geen verbinding' };
  }
}

export function useTravelVideos() {
  const [data, setData] = useState<TravelVideosSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refetch = useCallback(async () => {
    setRefreshing(true);
    const res = await fetchSnapshot(true);
    if (res.data) setData(res.data);
    setError(res.error);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchSnapshot(false).then((res) => {
      if (cancelled) return;
      if (res.data) setData(res.data);
      setError(res.error);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateMeta = useCallback(async (id: string, input: TravelVideoMetaInput): Promise<string | null> => {
    try {
      const res = await fetch(`/api/travel-videos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return body.error ?? 'Opslaan mislukt';

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          videos: prev.videos.map((v) =>
            v.id === id
              ? {
                  ...v,
                  customTitle: input.title,
                  title: input.title || v.title,
                  tripDate: input.trip_date,
                  location: input.location,
                  description: input.description,
                }
              : v,
          ),
        };
      });
      return null;
    } catch {
      return 'Geen verbinding';
    }
  }, []);

  return { data, error, loading, refreshing, refetch, updateMeta };
}
