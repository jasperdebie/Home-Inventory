import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyInvoicePatch, isUuid, parseInvoiceInput } from './validate.ts';
import type { Invoice } from './shared.ts';

const UUID_A = '0b6f3f5e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
const UUID_B = '1c7f3f5e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
const IMG = `/api/uploads/${UUID_A}.webp`;
const PDF = `/api/uploads/${UUID_B}.pdf`;

function current(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: UUID_A, title: 'Wasmachine', store: 'Coolblue', purchase_date: '2026-01-10',
    warranty_months: 24, warranty_until: '2028-01-10', warranty_until_manual: false,
    created_at: '2026-01-10T10:00:00Z', files: [{ id: UUID_A, url: IMG, kind: 'image' }],
    ...overrides,
  };
}

function ok<T>(r: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!r.ok) assert.fail(r.error);
  return r.value;
}

function err(r: { ok: boolean; error?: string }): string {
  assert.equal(r.ok, false);
  return r.error!;
}

test('parseInvoiceInput: minimale geldige invoer', () => {
  const v = ok(parseInvoiceInput({ title: '  Wasmachine ', purchase_date: '2026-03-15', warranty_months: 24 }));
  assert.equal(v.title, 'Wasmachine');
  assert.equal(v.store, null);
  assert.equal(v.warranty_until, '2028-03-15');
  assert.equal(v.warranty_until_manual, false);
  assert.deepEqual(v.files, []);
});

test('parseInvoiceInput: verplichte velden en ongeldige datums', () => {
  assert.match(err(parseInvoiceInput({ title: ' ', purchase_date: '2026-03-15' })), /Omschrijving/);
  assert.match(err(parseInvoiceInput({ title: 'X', purchase_date: '2026-02-30' })), /aankoopdatum/);
  assert.match(err(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', warranty_months: -1 })), /Garantietermijn/);
  assert.match(err(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', warranty_months: 1.5 })), /Garantietermijn/);
  assert.match(err(parseInvoiceInput(null)), /Ongeldige invoer/);
});

test('parseInvoiceInput: 0 of leeg = geen garantie', () => {
  for (const months of [0, '', null, undefined]) {
    const v = ok(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', warranty_months: months }));
    assert.equal(v.warranty_months, null);
    assert.equal(v.warranty_until, null);
  }
});

test('parseInvoiceInput: automatisch negeert een meegestuurde einddatum', () => {
  const v = ok(parseInvoiceInput({
    title: 'X', purchase_date: '2026-03-15', warranty_months: 12, warranty_until: '2030-01-01',
  }));
  assert.equal(v.warranty_until, '2027-03-15');
});

test('parseInvoiceInput: handmatige einddatum', () => {
  const v = ok(parseInvoiceInput({
    title: 'X', purchase_date: '2026-03-15', warranty_months: 24,
    warranty_until: '2031-03-15', warranty_until_manual: true,
  }));
  assert.equal(v.warranty_until, '2031-03-15');
  assert.equal(v.warranty_until_manual, true);

  assert.match(
    err(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', warranty_until: '2026-03-14', warranty_until_manual: true })),
    /vóór de aankoopdatum/,
  );
  assert.match(
    err(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', warranty_until: null, warranty_until_manual: true })),
    /einde garantie/,
  );
});

test('parseInvoiceInput: bestanden — soort volgt uit de URL, dubbels weg, vreemde URL geweigerd', () => {
  const v = ok(parseInvoiceInput({
    title: 'X', purchase_date: '2026-03-15',
    files: [{ url: PDF, kind: 'image' }, { url: IMG }, { url: PDF }],
  }));
  assert.deepEqual(v.files, [{ url: PDF, kind: 'pdf' }, { url: IMG, kind: 'image' }]);

  assert.match(
    err(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', files: [{ url: 'https://evil.example/x.pdf' }] })),
    /Ongeldig bestand/,
  );
  const many = Array.from({ length: 21 }, (_, i) => ({ url: `/api/uploads/${UUID_A.slice(0, -2)}${String(i).padStart(2, '0')}.webp` }));
  assert.match(err(parseInvoiceInput({ title: 'X', purchase_date: '2026-03-15', files: many })), /Maximaal/);
});

test('applyInvoicePatch: enkel de titel wijzigen behoudt de rest', () => {
  const { input, removedUrls } = ok(applyInvoicePatch(current(), { title: 'Droogkast' }));
  assert.equal(input.title, 'Droogkast');
  assert.equal(input.warranty_until, '2028-01-10');
  assert.deepEqual(input.files, [{ url: IMG, kind: 'image' }]);
  assert.deepEqual(removedUrls, []);
});

test('applyInvoicePatch: automatisch herberekent bij nieuwe datum of termijn', () => {
  assert.equal(ok(applyInvoicePatch(current(), { purchase_date: '2026-02-01' })).input.warranty_until, '2028-02-01');
  assert.equal(ok(applyInvoicePatch(current(), { warranty_months: 36 })).input.warranty_until, '2029-01-10');
  assert.equal(ok(applyInvoicePatch(current(), { warranty_months: 0 })).input.warranty_until, null);
});

test('applyInvoicePatch: handmatige einddatum blijft staan bij nieuwe datum of termijn', () => {
  const manual = current({ warranty_until: '2031-01-10', warranty_until_manual: true });
  const a = ok(applyInvoicePatch(manual, { purchase_date: '2026-02-01' })).input;
  assert.equal(a.warranty_until, '2031-01-10');
  assert.equal(a.warranty_until_manual, true);
  assert.equal(ok(applyInvoicePatch(manual, { warranty_months: 12 })).input.warranty_until, '2031-01-10');
});

test('applyInvoicePatch: handmatig → automatisch herberekent', () => {
  const manual = current({ warranty_until: '2031-01-10', warranty_until_manual: true });
  const v = ok(applyInvoicePatch(manual, { warranty_until_manual: false })).input;
  assert.equal(v.warranty_until, '2028-01-10');
  assert.equal(v.warranty_until_manual, false);
});

test('applyInvoicePatch: aankoopdatum na de handmatige einddatum wordt geweigerd', () => {
  const manual = current({ warranty_until: '2026-06-01', warranty_until_manual: true });
  assert.match(err(applyInvoicePatch(manual, { purchase_date: '2026-07-01' })), /vóór de aankoopdatum/);
});

test('applyInvoicePatch: verwijderde bestanden worden teruggegeven', () => {
  const { input, removedUrls } = ok(applyInvoicePatch(current(), { files: [{ url: PDF }] }));
  assert.deepEqual(input.files, [{ url: PDF, kind: 'pdf' }]);
  assert.deepEqual(removedUrls, [IMG]);
});

test('isUuid', () => {
  assert.equal(isUuid(UUID_A), true);
  assert.equal(isUuid('abc'), false);
});
