import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fileKindFromUrl, matchesSearch, sortInvoices, warrantyEndDate, warrantyLabel, warrantyStatus, warrantyTermLabel,
  type Invoice,
} from './shared.ts';

const UUID = '0b6f3f5e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';

function invoice(overrides: Partial<Invoice>): Invoice {
  return {
    id: UUID, title: 'Wasmachine', store: 'Coolblue', purchase_date: '2026-01-10',
    warranty_months: 24, warranty_until: '2028-01-10', warranty_until_manual: false,
    created_at: '2026-01-10T10:00:00Z', files: [],
    ...overrides,
  };
}

test('warrantyEndDate telt maanden op en kapt af op het maandeinde', () => {
  assert.equal(warrantyEndDate('2026-03-15', 24), '2028-03-15');
  assert.equal(warrantyEndDate('2026-01-31', 1), '2026-02-28');
  assert.equal(warrantyEndDate('2028-01-31', 1), '2028-02-29');
  assert.equal(warrantyEndDate('2028-02-29', 12), '2029-02-28');
  assert.equal(warrantyEndDate('2026-11-30', 3), '2027-02-28');
});

test('warrantyEndDate geeft null zonder garantie', () => {
  assert.equal(warrantyEndDate('2026-03-15', null), null);
  assert.equal(warrantyEndDate('2026-03-15', 0), null);
});

test('warrantyStatus op de grensdagen', () => {
  assert.equal(warrantyStatus(null, '2026-12-25'), 'none');
  assert.equal(warrantyStatus('2026-12-25', '2026-12-25'), 'expiring'); // de dag zelf telt nog
  assert.equal(warrantyStatus('2026-12-24', '2026-12-25'), 'expired');
  assert.equal(warrantyStatus('2027-02-23', '2026-12-25'), 'expiring'); // precies 60 dagen
  assert.equal(warrantyStatus('2027-02-24', '2026-12-25'), 'active'); // 61 dagen
});

test('warrantyLabel', () => {
  const today = '2026-12-25';
  assert.equal(warrantyLabel(null, today), 'Geen garantie');
  assert.equal(warrantyLabel('2026-12-25', today), 'Laatste dag garantie');
  assert.equal(warrantyLabel('2026-12-26', today), 'Nog 1 dag');
  assert.equal(warrantyLabel('2027-01-24', today), 'Nog 30 dagen');
  assert.equal(warrantyLabel('2027-03-01', today), 'Nog 2 maanden');
  assert.equal(warrantyLabel('2028-02-24', today), 'Nog 13 maanden');
  assert.equal(warrantyLabel('2028-12-25', today), 'Nog 2 jaar');
  assert.equal(warrantyLabel('2029-03-30', today), 'Nog 2 jaar en 3 maanden');
  assert.equal(warrantyLabel('2026-03-03', today), 'Verlopen op 3 maart 2026');
});

test('warrantyTermLabel', () => {
  assert.equal(warrantyTermLabel(null), 'Geen garantie');
  assert.equal(warrantyTermLabel(24), '2 jaar');
  assert.equal(warrantyTermLabel(6), '6 maanden');
  assert.equal(warrantyTermLabel(1), '1 maand');
  assert.equal(warrantyTermLabel(30), '2 jaar en 6 maanden');
});

test('fileKindFromUrl aanvaardt enkel eigen uploads', () => {
  assert.equal(fileKindFromUrl(`/api/uploads/${UUID}.webp`), 'image');
  assert.equal(fileKindFromUrl(`/api/uploads/${UUID}.pdf`), 'pdf');
  assert.equal(fileKindFromUrl(`/api/uploads/${UUID}.png`), null);
  assert.equal(fileKindFromUrl(`https://example.com/api/uploads/${UUID}.pdf`), null);
  assert.equal(fileKindFromUrl(`/api/uploads/../${UUID}.pdf`), null);
  assert.equal(fileKindFromUrl(42), null);
});

test('fileKindFromUrl aanvaardt bestanden in Google Drive', () => {
  assert.equal(fileKindFromUrl('/api/invoice-files/1AbC_dEf-GhIjKlMnOp.webp'), 'image');
  assert.equal(fileKindFromUrl('/api/invoice-files/1AbC_dEf-GhIjKlMnOp.pdf'), 'pdf');
  assert.equal(fileKindFromUrl('/api/invoice-files/../x.pdf'), null);
  assert.equal(fileKindFromUrl('/api/invoice-files/1AbC_dEf-GhIjKlMnOp.png'), null);
});

test('sortInvoices op einde garantie zet facturen zonder garantie achteraan', () => {
  const list = [
    invoice({ title: 'C', warranty_until: null }),
    invoice({ title: 'B', warranty_until: '2027-05-01' }),
    invoice({ title: 'A', warranty_until: '2026-05-01' }),
  ];
  assert.deepEqual(sortInvoices(list, 'warranty_asc').map((i) => i.title), ['A', 'B', 'C']);
});

test('sortInvoices op aankoopdatum: nieuwste eerst', () => {
  const list = [
    invoice({ title: 'Oud', purchase_date: '2024-01-01' }),
    invoice({ title: 'Nieuw', purchase_date: '2026-06-01' }),
  ];
  assert.deepEqual(sortInvoices(list, 'purchase_desc').map((i) => i.title), ['Nieuw', 'Oud']);
});

test('matchesSearch zoekt in omschrijving en winkel', () => {
  const i = invoice({ title: 'Wasmachine Miele', store: 'Krëfel' });
  assert.equal(matchesSearch(i, 'miele'), true);
  assert.equal(matchesSearch(i, 'KRËFEL'), true);
  assert.equal(matchesSearch(i, '  '), true);
  assert.equal(matchesSearch(i, 'droogkast'), false);
});
