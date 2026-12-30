'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Voucher } from '@/lib/vouchers/shared';
import type { VoucherInput } from '@/lib/vouchers/validate';
import {
  apiCreateVoucher,
  apiDeleteVoucher,
  apiFetchVouchers,
  apiUpdateVoucher,
} from '@/lib/vouchers/client';

export function useVouchers() {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const reload = useCallback(async () => {
    const res = await apiFetchVouchers();
    if (res.data) {
      setVouchers(res.data);
      setLoadError(false);
    } else {
      setLoadError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiFetchVouchers().then((res) => {
      if (cancelled) return;
      if (res.data) {
        setVouchers(res.data);
        setLoadError(false);
      } else {
        setLoadError(true);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const createVoucher = useCallback(async (input: VoucherInput): Promise<string | null> => {
    const res = await apiCreateVoucher(input);
    if (res.data) {
      setVouchers((prev) => [res.data!, ...prev]);
      return null;
    }
    return res.error ?? 'Opslaan mislukt';
  }, []);

  const updateVoucher = useCallback(
    async (id: string, patch: Partial<VoucherInput>): Promise<string | null> => {
      const res = await apiUpdateVoucher(id, patch);
      if (res.data) {
        setVouchers((prev) => prev.map((v) => (v.id === id ? res.data! : v)));
        return null;
      }
      return res.error ?? 'Bijwerken mislukt';
    },
    [],
  );

  const deleteVoucher = useCallback(async (id: string): Promise<string | null> => {
    const err = await apiDeleteVoucher(id);
    if (!err) setVouchers((prev) => prev.filter((v) => v.id !== id));
    return err;
  }, []);

  return {
    vouchers,
    loading,
    loadError,
    reload,
    createVoucher,
    updateVoucher,
    deleteVoucher,
  };
}
