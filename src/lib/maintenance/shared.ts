// Gedeelde types en pure logica voor de module "Woningonderhoud & Klusjes".
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.
import { addMonths, daysBetween, formatLongDate, isDateKey, todayKey } from '../tasks/shared.ts';

export { addMonths, formatLongDate, isDateKey, todayKey };

export type MaintenanceArea =
  | 'heating'
  | 'ventilation'
  | 'plumbing'
  | 'roof_exterior'
  | 'garden'
  | 'electricity'
  | 'safety'
  | 'interior'
  | 'general';

export type ProjectStatus = 'idea' | 'planned' | 'in_progress' | 'done';
export type ProjectPriority = 'low' | 'medium' | 'high';

export interface MaintenancePhoto {
  url: string;
  caption?: string | null;
}

export interface MaintenanceHome {
  id: string;
  name: string;
  address: string | null;
  sort_order: number;
  created_at: string;
}

export interface MaintenanceInvoiceRef {
  id: string;
  title: string;
  store: string | null;
  purchase_date: string;
}

export interface MaintenanceLog {
  id: string;
  item_id: string;
  done_date: string;
  provider: string | null;
  cost_eur: number | null;
  invoice_id: string | null;
  invoice_title: string | null;
  photo_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface MaintenanceItem {
  id: string;
  home_id: string | null;
  home_name: string | null;
  title: string;
  area: MaintenanceArea;
  interval_months: number;
  last_done_date: string | null;
  next_due_date: string;
  provider: string | null;
  estimated_cost_eur: number | null;
  notes: string | null;
  photo_url: string | null;
  created_at: string;
  logs: MaintenanceLog[];
}

export interface HouseProject {
  id: string;
  home_id: string | null;
  home_name: string | null;
  title: string;
  area: MaintenanceArea;
  status: ProjectStatus;
  priority: ProjectPriority;
  estimated_cost_eur: number | null;
  actual_cost_eur: number | null;
  target_date: string | null;
  invoice_id: string | null;
  invoice_title: string | null;
  notes: string | null;
  photos: MaintenancePhoto[];
  created_at: string;
}

export interface MaintenanceSnapshot {
  homes: MaintenanceHome[];
  items: MaintenanceItem[];
  projects: HouseProject[];
  invoices: MaintenanceInvoiceRef[];
}

export const MAINTENANCE_DRIVE_FOLDER_ENV = 'GOOGLE_DRIVE_MAINTENANCE_FOLDER_ID';
export const MAINTENANCE_DRIVE_URL_PREFIX = '/api/maintenance-files/';
/** Bijlagen naast foto's (foto's worden altijd .webp): extensie → content-type. */
export const MAINTENANCE_DOCUMENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain; charset=utf-8',
};
export const MAINTENANCE_DRIVE_FILE_PATTERN = /^([A-Za-z0-9_-]{10,100})\.(webp|pdf|docx?|xlsx?|txt)$/;

/** True als de URL naar een bijlage (geen foto) wijst. */
export function isMaintenanceDocumentUrl(url: string | null | undefined): boolean {
  return !!url && !url.toLowerCase().endsWith('.webp');
}

export function maintenanceFileExtension(url: string): string {
  return url.slice(url.lastIndexOf('.') + 1).toLowerCase();
}
export const MAINTENANCE_WARNING_DAYS = 30;
export const MAX_PROJECT_PHOTOS = 10;

export const MAINTENANCE_AREAS: { value: MaintenanceArea; icon: string; label: string }[] = [
  { value: 'heating', icon: '🔥', label: 'Verwarming & ketel' },
  { value: 'ventilation', icon: '💨', label: 'Ventilatie & airco' },
  { value: 'plumbing', icon: '💧', label: 'Water & sanitair' },
  { value: 'roof_exterior', icon: '🏠', label: 'Dak, gevel & goten' },
  { value: 'garden', icon: '🌿', label: 'Tuin & terras' },
  { value: 'electricity', icon: '☀️', label: 'Elektriciteit & zonnepanelen' },
  { value: 'safety', icon: '🚨', label: 'Veiligheid & melders' },
  { value: 'interior', icon: '🛋️', label: 'Binnen & kamers' },
  { value: 'general', icon: '🔧', label: 'Algemeen' },
];

export const PROJECT_STATUSES: { value: ProjectStatus; icon: string; label: string; badge: string }[] = [
  { value: 'idea', icon: '💡', label: 'Idee', badge: 'bg-gray-100 text-gray-700 border-gray-200' },
  { value: 'planned', icon: '📅', label: 'Gepland', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  { value: 'in_progress', icon: '🔨', label: 'Bezig', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'done', icon: '✅', label: 'Klaar', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
];

export const PROJECT_PRIORITIES: { value: ProjectPriority; label: string; badge: string; rank: number }[] = [
  { value: 'high', label: 'Hoog', badge: 'bg-red-100 text-red-800', rank: 0 },
  { value: 'medium', label: 'Normaal', badge: 'bg-amber-100 text-amber-800', rank: 1 },
  { value: 'low', label: 'Laag', badge: 'bg-gray-100 text-gray-600', rank: 2 },
];

export const INTERVAL_PRESETS = [
  { months: 3, label: '3 maanden' },
  { months: 6, label: '6 maanden' },
  { months: 12, label: 'Jaarlijks' },
  { months: 24, label: '2-jaarlijks' },
  { months: 60, label: '5-jaarlijks' },
] as const;

export interface MaintenanceTemplate {
  title: string;
  area: MaintenanceArea;
  interval_months: number;
  estimated_cost_eur: number | null;
  notes: string;
}

/** Vlaamse snelstart-lijst met veelvoorkomend woningonderhoud. */
export const MAINTENANCE_TEMPLATES: MaintenanceTemplate[] = [
  {
    title: 'Ketelonderhoud (gasketel)',
    area: 'heating',
    interval_months: 24,
    estimated_cost_eur: 160,
    notes: '2-jaarlijks verplicht in Vlaanderen (erkend technicus + attest bewaren).',
  },
  {
    title: 'Ventilatiefilters vervangen',
    area: 'ventilation',
    interval_months: 6,
    estimated_cost_eur: 35,
    notes: 'Filters stofzuigen of vervangen voor gezonde binnenlucht.',
  },
  {
    title: 'Rookmelders testen & stofvrij maken',
    area: 'safety',
    interval_months: 12,
    estimated_cost_eur: null,
    notes: 'Testknop indrukken op elke verdieping en batterijstatus checken.',
  },
  {
    title: 'Regenwaterfilter & pomp nakijken',
    area: 'plumbing',
    interval_months: 6,
    estimated_cost_eur: 25,
    notes: 'Voorfilter/fijnfilter uitspoelen en koolstoffilter tijdig vervangen.',
  },
  {
    title: 'Dakgoten & regenafvoer reinigen',
    area: 'roof_exterior',
    interval_months: 12,
    estimated_cost_eur: null,
    notes: 'Bladeren en mos verwijderen (best in november/december na de herfst).',
  },
  {
    title: 'Grote tuinbeurt & snoeien',
    area: 'garden',
    interval_months: 6,
    estimated_cost_eur: null,
    notes: 'Voorjaars- en najaarssnoei, gazon en terras nakijken.',
  },
  {
    title: 'Waterontharder nazicht & zout',
    area: 'plumbing',
    interval_months: 12,
    estimated_cost_eur: 90,
    notes: 'Zoutvoorraad bijvullen en jaarlijks nazicht/ontsmetting.',
  },
  {
    title: 'Zonnepanelen & omvormer check',
    area: 'electricity',
    interval_months: 12,
    estimated_cost_eur: null,
    notes: 'Visuele controle panelen op vuil/schaduw en opbrengst vergelijken.',
  },
];

export function areaMeta(area: MaintenanceArea) {
  return MAINTENANCE_AREAS.find((a) => a.value === area) ?? MAINTENANCE_AREAS[MAINTENANCE_AREAS.length - 1];
}

export function projectStatusMeta(status: ProjectStatus) {
  return PROJECT_STATUSES.find((s) => s.value === status) ?? PROJECT_STATUSES[0];
}

export function projectPriorityMeta(priority: ProjectPriority) {
  return PROJECT_PRIORITIES.find((p) => p.value === priority) ?? PROJECT_PRIORITIES[1];
}

export function isValidMaintenancePhotoUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (!url.startsWith(MAINTENANCE_DRIVE_URL_PREFIX)) return false;
  return MAINTENANCE_DRIVE_FILE_PATTERN.test(url.slice(MAINTENANCE_DRIVE_URL_PREFIX.length));
}

export function extractMaintenanceDriveFileId(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(MAINTENANCE_DRIVE_URL_PREFIX)) return null;
  const match = MAINTENANCE_DRIVE_FILE_PATTERN.exec(url.slice(MAINTENANCE_DRIVE_URL_PREFIX.length));
  return match ? match[1] : null;
}

export function formatIntervalLabel(months: number): string {
  if (months === 12) return 'Jaarlijks';
  if (months === 24) return '2-jaarlijks';
  if (months % 12 === 0) return `Om de ${months / 12} jaar`;
  return `Om de ${months} mnd`;
}

export function formatEuro(amount: number | null | undefined, digits = 0): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '–';
  return `€ ${amount.toLocaleString('nl-BE', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export type DueStatus = 'overdue' | 'soon' | 'ok';

export interface MaintenanceDueInfo {
  status: DueStatus;
  daysUntil: number;
  label: string;
}

export function maintenanceDueInfo(item: Pick<MaintenanceItem, 'next_due_date'>, today: string): MaintenanceDueInfo {
  const days = daysBetween(today, item.next_due_date);
  if (days < 0) {
    const abs = Math.abs(days);
    return {
      status: 'overdue',
      daysUntil: days,
      label: abs === 1 ? '1 dag over tijd' : `${abs} dagen over tijd`,
    };
  }
  if (days === 0) {
    return { status: 'soon', daysUntil: 0, label: 'Vandaag gepland' };
  }
  if (days === 1) {
    return { status: 'soon', daysUntil: 1, label: 'Morgen gepland' };
  }
  if (days <= MAINTENANCE_WARNING_DAYS) {
    return { status: 'soon', daysUntil: days, label: `Over ${days} dagen (${formatLongDate(item.next_due_date)})` };
  }
  return { status: 'ok', daysUntil: days, label: formatLongDate(item.next_due_date) };
}

export function isMaintenanceAlert(status: DueStatus): boolean {
  return status === 'overdue' || status === 'soon';
}

export interface MaintenanceSummary {
  dueAlertCount: number;
  totalItems: number;
  spentThisYearEur: number;
  openProjectCount: number;
  openProjectsBudgetEur: number;
  doneProjectCount: number;
}

export function computeMaintenanceSummary(
  items: MaintenanceItem[],
  projects: HouseProject[],
  today: string,
): MaintenanceSummary {
  const yearPrefix = today.slice(0, 4);
  let dueAlertCount = 0;
  let spentThisYearEur = 0;

  for (const item of items) {
    if (isMaintenanceAlert(maintenanceDueInfo(item, today).status)) dueAlertCount++;
    for (const log of item.logs) {
      if (log.done_date.startsWith(yearPrefix) && typeof log.cost_eur === 'number') {
        spentThisYearEur += log.cost_eur;
      }
    }
  }

  let openProjectCount = 0;
  let openProjectsBudgetEur = 0;
  let doneProjectCount = 0;

  for (const p of projects) {
    if (p.status === 'done') {
      doneProjectCount++;
    } else {
      openProjectCount++;
      if (typeof p.estimated_cost_eur === 'number') openProjectsBudgetEur += p.estimated_cost_eur;
    }
  }

  return {
    dueAlertCount,
    totalItems: items.length,
    spentThisYearEur: Math.round(spentThisYearEur * 100) / 100,
    openProjectCount,
    openProjectsBudgetEur: Math.round(openProjectsBudgetEur * 100) / 100,
    doneProjectCount,
  };
}

export function sortMaintenanceItems(items: MaintenanceItem[]): MaintenanceItem[] {
  return [...items].sort(
    (a, b) => a.next_due_date.localeCompare(b.next_due_date) || a.title.localeCompare(b.title, 'nl-BE'),
  );
}

const STATUS_RANK: Record<ProjectStatus, number> = {
  in_progress: 0,
  planned: 1,
  idea: 2,
  done: 3,
};

export function sortHouseProjects(projects: HouseProject[]): HouseProject[] {
  return [...projects].sort((a, b) => {
    const sr = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (sr !== 0) return sr;
    const pr = projectPriorityMeta(a.priority).rank - projectPriorityMeta(b.priority).rank;
    if (pr !== 0) return pr;
    return a.title.localeCompare(b.title, 'nl-BE');
  });
}
