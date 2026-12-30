import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVoucherSpend,
  computeVoucherTotals,
  extractVoucherDriveFileId,
  sortVouchers,
  voucherExpiryInfo,
  voucherFileKindFromUrl,
  type Voucher,
} from './shared.ts';
import { applyVoucherPatch, parseVoucherInput } from './validate.ts';

function sampleVoucher(overrides: Partial<Voucher> = {}): Voucher {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    store: 'Bol.com',
    title: 'Kerstcadeau',
    initial_amount_eur: 100,
    remaining_amount_eur: 65,
    code: 'BOL-1234-5678',
    pin: '4321',
    owner: 'shared',
    received_from: 'Mama',
    received_date: '2026-12-25',
    expires_at: '2027-01-20',
    status: 'active',
    notes: null,
    files: [{ url: '/api/voucher-files/1AbCdEfGhIjKlMnOpQrStUv.webp', kind: 'image' }],
    created_at: '2026-12-25T12:00:00Z',
    ...overrides,
  };
}

test('voucherExpiryInfo flags overdue, urgent (<=7d), soon (<=30d) and ok accurately', () => {
  const today = '2026-12-30';
  assert.equal(voucherExpiryInfo({ status: 'active', expires_at: '2026-12-28' }, today).level, 'overdue');
  assert.equal(voucherExpiryInfo({ status: 'active', expires_at: '2027-01-03' }, today).level, 'urgent');
  assert.equal(voucherExpiryInfo({ status: 'active', expires_at: '2027-01-25' }, today).level, 'soon');
  assert.equal(voucherExpiryInfo({ status: 'active', expires_at: '2027-06-01' }, today).level, 'ok');
  assert.equal(voucherExpiryInfo({ status: 'used', expires_at: '2027-01-03' }, today).level, 'none');
});

test('computeVoucherTotals & applyVoucherSpend compute remaining balances cleanly', () => {
  const list: Voucher[] = [
    sampleVoucher({ id: '1', remaining_amount_eur: 65, owner: 'shared', expires_at: '2027-01-15' }),
    sampleVoucher({ id: '2', remaining_amount_eur: 50, owner: 'person_1', expires_at: '2027-09-01' }),
    sampleVoucher({ id: '3', remaining_amount_eur: 25, owner: 'person_2', expires_at: null }),
    sampleVoucher({ id: '4', remaining_amount_eur: 40, status: 'used' }),
  ];

  const totals = computeVoucherTotals(list, '2026-12-30');
  assert.equal(totals.activeCount, 3);
  assert.equal(totals.expiringCount, 1);
  assert.equal(totals.totalRemainingEur, 140);
  assert.equal(totals.sharedRemainingEur, 65);
  assert.equal(totals.person1RemainingEur, 50);
  assert.equal(totals.person2RemainingEur, 25);

  assert.deepEqual(applyVoucherSpend(65, 20), { remaining_amount_eur: 45, status: 'active' });
  assert.deepEqual(applyVoucherSpend(45, 50), { remaining_amount_eur: 0, status: 'used' });
});

test('voucher file validation, parsing, patching & sorting work cleanly', () => {
  const pdfUrl = '/api/voucher-files/1AbCdEfGhIjKlMnOpQrStUv.pdf';
  assert.equal(voucherFileKindFromUrl(pdfUrl), 'pdf');
  assert.equal(extractVoucherDriveFileId(pdfUrl), '1AbCdEfGhIjKlMnOpQrStUv');
  assert.equal(voucherFileKindFromUrl('https://evil.example/a.pdf'), null);

  const ok = parseVoucherInput({
    store: 'Coolblue',
    initial_amount_eur: '75,50',
    expires_at: '2027-03-01',
    files: [{ url: pdfUrl }],
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.initial_amount_eur, 75.5);
    assert.equal(ok.value.remaining_amount_eur, 75.5);
    assert.equal(ok.value.files[0].kind, 'pdf');
  }

  const patched = applyVoucherPatch(sampleVoucher(), { files: [] });
  assert.equal(patched.ok, true);
  if (patched.ok) {
    assert.deepEqual(patched.value.removedFileUrls, ['/api/voucher-files/1AbCdEfGhIjKlMnOpQrStUv.webp']);
  }

  const sorted = sortVouchers(
    [
      sampleVoucher({ id: 'a', store: 'Zonder datum', expires_at: null }),
      sampleVoucher({ id: 'b', store: 'Later', expires_at: '2027-06-01' }),
      sampleVoucher({ id: 'c', store: 'Snelst', expires_at: '2027-01-10' }),
    ],
    'expiry_asc',
  );
  assert.deepEqual(sorted.map((v) => v.store), ['Snelst', 'Later', 'Zonder datum']);
});
