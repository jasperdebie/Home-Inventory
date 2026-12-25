'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Invoice } from '@/lib/invoices/shared';
import { invoicesApi, type InvoicePatch } from '@/lib/invoices/client';

export function useInvoice(id: string) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const refetch = useCallback(async () => {
    try {
      const res = await fetch(`/api/invoices/${id}`);
      if (res.status === 404) {
        setNotFound(true);
        return;
      }
      if (res.ok) setInvoice(await res.json());
    } catch {
      /* netwerkfout */
    }
  }, [id]);

  useEffect(() => {
    refetch().finally(() => setLoading(false));
  }, [refetch]);

  const updateInvoice = useCallback(
    async (patch: InvoicePatch) => {
      const error = await invoicesApi.update(id, patch);
      await refetch();
      return error;
    },
    [id, refetch],
  );

  const deleteInvoice = useCallback(() => invoicesApi.remove(id), [id]);

  return { invoice, loading, notFound, refetch, updateInvoice, deleteInvoice };
}
