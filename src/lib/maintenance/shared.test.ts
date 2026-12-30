import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMaintenanceSummary,
  extractMaintenanceDriveFileId,
  formatIntervalLabel,
  isValidMaintenancePhotoUrl,
  maintenanceDueInfo,
  sortHouseProjects,
  type HouseProject,
  type MaintenanceItem,
} from './shared.ts';
import {
  applyHouseProjectPatch,
  applyMaintenanceItemPatch,
  parseHouseProjectInput,
  parseMaintenanceHomeInput,
  parseMaintenanceItemInput,
  parseMaintenanceLogInput,
} from './validate.ts';

function sampleItem(overrides: Partial<MaintenanceItem> = {}): MaintenanceItem {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    home_id: '55555555-5555-5555-5555-555555555555',
    home_name: 'Woning 1',
    title: 'Ketelonderhoud',
    area: 'heating',
    interval_months: 24,
    last_done_date: '2025-01-15',
    next_due_date: '2027-01-15',
    provider: 'Janssens Sanitair',
    estimated_cost_eur: 160,
    notes: '2-jaarlijks verplicht',
    photo_url: '/api/maintenance-files/1AbCdEfGhIjKlMnOpQrStUv.webp',
    created_at: '2026-12-01T12:00:00Z',
    logs: [
      {
        id: '22222222-2222-2222-2222-222222222222',
        item_id: '11111111-1111-1111-1111-111111111111',
        done_date: '2026-06-10',
        provider: 'Janssens Sanitair',
        cost_eur: 155,
        invoice_id: null,
        invoice_title: null,
        photo_url: null,
        notes: 'Attest in orde',
        created_at: '2026-06-10T10:00:00Z',
      },
    ],
    ...overrides,
  };
}

function sampleProject(overrides: Partial<HouseProject> = {}): HouseProject {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    home_id: '55555555-5555-5555-5555-555555555555',
    home_name: 'Woning 1',
    title: 'Tuinhuis schilderen',
    area: 'garden',
    status: 'planned',
    priority: 'medium',
    estimated_cost_eur: 250,
    actual_cost_eur: null,
    target_date: '2027-05-01',
    invoice_id: null,
    invoice_title: null,
    notes: '2 lagen beits',
    photos: [{ url: '/api/maintenance-files/9ZyXwVuTsRqPoNmLkJiHgFe.webp', caption: 'Voor' }],
    created_at: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

test('maintenanceDueInfo detects overdue, soon (<=30d) and ok items', () => {
  const today = '2026-12-30';
  assert.equal(maintenanceDueInfo({ next_due_date: '2026-12-25' }, today).status, 'overdue');
  assert.equal(maintenanceDueInfo({ next_due_date: '2027-01-15' }, today).status, 'soon');
  assert.equal(maintenanceDueInfo({ next_due_date: '2027-03-01' }, today).status, 'ok');
  assert.equal(formatIntervalLabel(24), '2-jaarlijks');
  assert.equal(formatIntervalLabel(6), 'Om de 6 mnd');
});

test('Drive photo URL validation accepts only own maintenance-files webp URLs', () => {
  const ok = '/api/maintenance-files/1AbCdEfGhIjKlMnOpQrStUv.webp';
  assert.equal(isValidMaintenancePhotoUrl(ok), true);
  assert.equal(extractMaintenanceDriveFileId(ok), '1AbCdEfGhIjKlMnOpQrStUv');
  assert.equal(isValidMaintenancePhotoUrl('/api/restaurant-files/1AbCdEfGhIjKlMnOpQrStUv.webp'), false);
  assert.equal(isValidMaintenancePhotoUrl('https://evil.example/x.webp'), false);
});

test('computeMaintenanceSummary & sortHouseProjects aggregate alerts, yearly spend and project budgets', () => {
  const items = [
    sampleItem({ next_due_date: '2027-01-10' }),
    sampleItem({ id: '2', title: 'Dakgoten', next_due_date: '2027-11-01', logs: [] }),
  ];
  const projects = [
    sampleProject({ id: 'a', title: 'Idee laag', status: 'idea', priority: 'low', estimated_cost_eur: 100 }),
    sampleProject({ id: 'b', title: 'Bezig hoog', status: 'in_progress', priority: 'high', estimated_cost_eur: 400 }),
    sampleProject({ id: 'c', title: 'Klaar', status: 'done', priority: 'high', estimated_cost_eur: 300 }),
  ];

  const summary = computeMaintenanceSummary(items, projects, '2026-12-30');
  assert.equal(summary.dueAlertCount, 1);
  assert.equal(summary.spentThisYearEur, 155);
  assert.equal(summary.openProjectCount, 2);
  assert.equal(summary.openProjectsBudgetEur, 500);
  assert.equal(summary.doneProjectCount, 1);

  const sorted = sortHouseProjects(projects);
  assert.deepEqual(sorted.map((p) => p.title), ['Bezig hoog', 'Idee laag', 'Klaar']);
});

test('parse and patch validators check fields and track removed Drive photos', () => {
  const okItem = parseMaintenanceItemInput({
    title: 'Ventilatiefilters',
    area: 'ventilation',
    interval_months: 6,
    next_due_date: '2027-06-01',
    estimated_cost_eur: '35,50',
  });
  assert.equal(okItem.ok, true);
  if (okItem.ok) assert.equal(okItem.value.estimated_cost_eur, 35.5);

  const patchedItem = applyMaintenanceItemPatch(sampleItem(), { photo_url: null });
  assert.equal(patchedItem.ok, true);
  if (patchedItem.ok) {
    assert.deepEqual(patchedItem.value.removedPhotoUrls, ['/api/maintenance-files/1AbCdEfGhIjKlMnOpQrStUv.webp']);
  }

  const okLog = parseMaintenanceLogInput({
    done_date: '2026-12-30',
    cost_eur: '165,00',
    invoice_id: '44444444-4444-4444-4444-444444444444',
  });
  assert.equal(okLog.ok, true);

  const okProject = parseHouseProjectInput({
    title: 'Terras voegen',
    area: 'garden',
    status: 'planned',
    priority: 'high',
    estimated_cost_eur: 120,
    photos: [{ url: '/api/maintenance-files/1AbCdEfGhIjKlMnOpQrStUv.webp', caption: 'Voor' }],
  });
  assert.equal(okProject.ok, true);

  const patchedProject = applyHouseProjectPatch(sampleProject(), { photos: [] });
  assert.equal(patchedProject.ok, true);
  if (patchedProject.ok) {
    assert.deepEqual(patchedProject.value.removedPhotoUrls, ['/api/maintenance-files/9ZyXwVuTsRqPoNmLkJiHgFe.webp']);
  }

  const okHome = parseMaintenanceHomeInput({ name: '  Waregem  ', address: 'Kerkstraat 1' });
  assert.equal(okHome.ok, true);
  if (okHome.ok) assert.equal(okHome.value.name, 'Waregem');
  assert.equal(parseMaintenanceHomeInput({ name: '  ' }).ok, false);
});
