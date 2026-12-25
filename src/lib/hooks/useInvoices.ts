'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Invoice } from '@/lib/invoices/shared';
import type { InvoiceInput } from '@/lib/invoices/validate';
import { invoicesApi } from '@/lib/invoices/client';

export function useInvoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const refetch = useCallback(async () => {
    try {
      const res = await fetch('/api/invoices');
      if (res.ok) {
        setInvoices(await res.json());
        setLoadError(false);
      } else {
        setLoadError(true);
      }
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    refetch().finally(() => setLoading(false));
  }, [refetch]);

  const createInvoice = useCallback(
    async (input: InvoiceInput) => {
      const error = await invoicesApi.create(input);
      await refetch();
      return error;
    },
    [refetch],
  );

  return { invoices, loading, loadError, refetch, createInvoice };
}
