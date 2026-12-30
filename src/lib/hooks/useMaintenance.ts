'use client';

import { useCallback, useEffect, useState } from 'react';
import type { HouseProject, MaintenanceInvoiceRef, MaintenanceItem } from '@/lib/maintenance/shared';
import type { HouseProjectInput, MaintenanceItemInput, MaintenanceLogInput } from '@/lib/maintenance/validate';
import {
  apiAddMaintenanceLog,
  apiCreateHouseProject,
  apiCreateMaintenanceItem,
  apiDeleteHouseProject,
  apiDeleteMaintenanceItem,
  apiDeleteMaintenanceLog,
  apiFetchMaintenance,
  apiUpdateHouseProject,
  apiUpdateMaintenanceItem,
} from '@/lib/maintenance/client';

export function useMaintenance() {
  const [items, setItems] = useState<MaintenanceItem[]>([]);
  const [projects, setProjects] = useState<HouseProject[]>([]);
  const [invoices, setInvoices] = useState<MaintenanceInvoiceRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const reload = useCallback(async () => {
    const res = await apiFetchMaintenance();
    if (res.data) {
      setItems(res.data.items);
      setProjects(res.data.projects);
      setInvoices(res.data.invoices);
      setLoadError(false);
    } else {
      setLoadError(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiFetchMaintenance().then((res) => {
      if (cancelled) return;
      if (res.data) {
        setItems(res.data.items);
        setProjects(res.data.projects);
        setInvoices(res.data.invoices);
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

  const createItem = useCallback(async (input: MaintenanceItemInput): Promise<string | null> => {
    const res = await apiCreateMaintenanceItem(input);
    if (res.data) {
      setItems((prev) => [res.data!, ...prev]);
      return null;
    }
    return res.error ?? 'Opslaan mislukt';
  }, []);

  const updateItem = useCallback(
    async (id: string, patch: Partial<MaintenanceItemInput>): Promise<string | null> => {
      const res = await apiUpdateMaintenanceItem(id, patch);
      if (res.data) {
        setItems((prev) => prev.map((it) => (it.id === id ? res.data! : it)));
        return null;
      }
      return res.error ?? 'Bijwerken mislukt';
    },
    [],
  );

  const deleteItem = useCallback(async (id: string): Promise<string | null> => {
    const err = await apiDeleteMaintenanceItem(id);
    if (!err) setItems((prev) => prev.filter((it) => it.id !== id));
    return err;
  }, []);

  const addLog = useCallback(async (itemId: string, input: MaintenanceLogInput): Promise<string | null> => {
    const res = await apiAddMaintenanceLog(itemId, input);
    if (res.data) {
      setItems((prev) => prev.map((it) => (it.id === itemId ? res.data! : it)));
      return null;
    }
    return res.error ?? 'Log opslaan mislukt';
  }, []);

  const deleteLog = useCallback(async (itemId: string, logId: string): Promise<string | null> => {
    const res = await apiDeleteMaintenanceLog(itemId, logId);
    if (res.data) {
      setItems((prev) => prev.map((it) => (it.id === itemId ? res.data! : it)));
      return null;
    }
    return res.error ?? 'Log verwijderen mislukt';
  }, []);

  const createProject = useCallback(async (input: HouseProjectInput): Promise<string | null> => {
    const res = await apiCreateHouseProject(input);
    if (res.data) {
      setProjects((prev) => [res.data!, ...prev]);
      return null;
    }
    return res.error ?? 'Klusje opslaan mislukt';
  }, []);

  const updateProject = useCallback(
    async (id: string, patch: Partial<HouseProjectInput>): Promise<string | null> => {
      const res = await apiUpdateHouseProject(id, patch);
      if (res.data) {
        setProjects((prev) => prev.map((p) => (p.id === id ? res.data! : p)));
        return null;
      }
      return res.error ?? 'Klusje bijwerken mislukt';
    },
    [],
  );

  const deleteProject = useCallback(async (id: string): Promise<string | null> => {
    const err = await apiDeleteHouseProject(id);
    if (!err) setProjects((prev) => prev.filter((p) => p.id !== id));
    return err;
  }, []);

  return {
    items,
    projects,
    invoices,
    loading,
    loadError,
    reload,
    createItem,
    updateItem,
    deleteItem,
    addLog,
    deleteLog,
    createProject,
    updateProject,
    deleteProject,
  };
}
