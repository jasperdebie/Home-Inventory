import { sql } from '@/lib/db';
import { deleteFromDrive } from '@/lib/drive';
import {
  extractMaintenanceDriveFileId,
  type HouseProject,
  type MaintenanceHome,
  type MaintenanceInvoiceRef,
  type MaintenanceItem,
  type MaintenancePhoto,
  type MaintenanceSnapshot,
} from '@/lib/maintenance/shared';

function parsePhotoArray(raw: unknown): MaintenancePhoto[] {
  if (Array.isArray(raw)) return raw as MaintenancePhoto[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as MaintenancePhoto[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeProject(row: HouseProject): HouseProject {
  return { ...row, photos: parsePhotoArray(row.photos) };
}

function normalizeItem(row: MaintenanceItem): MaintenanceItem {
  return { ...row, logs: Array.isArray(row.logs) ? row.logs : [] };
}

function itemColumns() {
  return sql`
    m.id, m.home_id, h.name AS home_name,
    m.title, m.area, m.interval_months,
    m.last_done_date::text AS last_done_date,
    m.next_due_date::text AS next_due_date,
    m.provider,
    m.estimated_cost_eur::float8 AS estimated_cost_eur,
    m.notes, m.photo_url, m.created_at,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', l.id,
            'item_id', l.item_id,
            'done_date', l.done_date::text,
            'provider', l.provider,
            'cost_eur', l.cost_eur::float8,
            'invoice_id', l.invoice_id,
            'invoice_title', inv.title,
            'photo_url', l.photo_url,
            'notes', l.notes,
            'created_at', l.created_at
          )
          ORDER BY l.done_date DESC, l.created_at DESC
        )
        FROM maintenance_logs l
        LEFT JOIN invoices inv ON inv.id = l.invoice_id
        WHERE l.item_id = m.id
      ),
      '[]'::json
    ) AS logs
  `;
}

function projectColumns() {
  return sql`
    p.id, p.home_id, h.name AS home_name,
    p.title, p.area, p.status, p.priority,
    p.estimated_cost_eur::float8 AS estimated_cost_eur,
    p.actual_cost_eur::float8 AS actual_cost_eur,
    p.target_date::text AS target_date,
    p.invoice_id,
    inv.title AS invoice_title,
    p.notes, p.photos, p.created_at
  `;
}

export async function findMaintenanceHomes(): Promise<MaintenanceHome[]> {
  return sql<MaintenanceHome[]>`
    SELECT id, name, address, sort_order, created_at
    FROM maintenance_homes
    ORDER BY sort_order ASC, created_at ASC
  `;
}

export async function findMaintenanceHome(id: string): Promise<MaintenanceHome | null> {
  const [row] = await sql<MaintenanceHome[]>`
    SELECT id, name, address, sort_order, created_at
    FROM maintenance_homes
    WHERE id = ${id}
  `;
  return row ?? null;
}

export async function findMaintenanceItems(): Promise<MaintenanceItem[]> {
  const rows = await sql<MaintenanceItem[]>`
    SELECT ${itemColumns()}
    FROM maintenance_items m
    LEFT JOIN maintenance_homes h ON h.id = m.home_id
    ORDER BY m.next_due_date ASC, m.title ASC
  `;
  return rows.map(normalizeItem);
}

export async function findMaintenanceItem(id: string): Promise<MaintenanceItem | null> {
  const [row] = await sql<MaintenanceItem[]>`
    SELECT ${itemColumns()}
    FROM maintenance_items m
    LEFT JOIN maintenance_homes h ON h.id = m.home_id
    WHERE m.id = ${id}
  `;
  return row ? normalizeItem(row) : null;
}

export async function findHouseProjects(): Promise<HouseProject[]> {
  const rows = await sql<HouseProject[]>`
    SELECT ${projectColumns()}
    FROM house_projects p
    LEFT JOIN maintenance_homes h ON h.id = p.home_id
    LEFT JOIN invoices inv ON inv.id = p.invoice_id
    ORDER BY p.created_at DESC, p.title ASC
  `;
  return rows.map(normalizeProject);
}

export async function findHouseProject(id: string): Promise<HouseProject | null> {
  const [row] = await sql<HouseProject[]>`
    SELECT ${projectColumns()}
    FROM house_projects p
    LEFT JOIN maintenance_homes h ON h.id = p.home_id
    LEFT JOIN invoices inv ON inv.id = p.invoice_id
    WHERE p.id = ${id}
  `;
  return row ? normalizeProject(row) : null;
}

export async function findInvoiceRefs(): Promise<MaintenanceInvoiceRef[]> {
  try {
    return await sql<MaintenanceInvoiceRef[]>`
      SELECT id, title, store, purchase_date::text AS purchase_date
      FROM invoices
      ORDER BY purchase_date DESC, title ASC
      LIMIT 200
    `;
  } catch {
    return [];
  }
}

export async function findMaintenanceSnapshot(): Promise<MaintenanceSnapshot> {
  const [homes, items, projects, invoices] = await Promise.all([
    findMaintenanceHomes(),
    findMaintenanceItems(),
    findHouseProjects(),
    findInvoiceRefs(),
  ]);
  return { homes, items, projects, invoices };
}

/** Verwijdert onderhoudsfoto's uit Google Drive; pas oproepen nadat de databasewijziging gelukt is. */
export async function deleteMaintenancePhotos(urls: (string | null | undefined)[]): Promise<void> {
  const uniqueIds = new Set<string>();
  for (const url of urls) {
    const fileId = extractMaintenanceDriveFileId(url);
    if (fileId) uniqueIds.add(fileId);
  }
  await Promise.all(
    Array.from(uniqueIds).map(async (fileId) => {
      try {
        await deleteFromDrive(fileId);
      } catch (error) {
        console.error('Onderhoudsfoto uit Drive verwijderen mislukt', error);
      }
    }),
  );
}
