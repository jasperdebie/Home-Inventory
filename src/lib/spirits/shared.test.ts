import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSpiritsSummary,
  extractSpiritDriveFileId,
  getStatusMeta,
  type Spirit,
} from './shared.ts';
import { applySpiritPatch, parseSpiritInput } from './validate.ts';

function makeSpirit(overrides: Partial<Spirit> = {}): Spirit {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Lagavulin 16',
    distillery: 'Lagavulin',
    category: 'whisky',
    style: 'Single Malt',
    country: 'Schotland · Islay',
    status: 'in_stock',
    fill_level: 'full',
    age_years: 16,
    abv: 43,
    volume_cl: 70,
    price_eur: 74.95,
    shop: 'DrankDozijn',
    rating: 9,
    tasted_at: '2027-01-01',
    tasting_notes: 'Turf, rook, zeezout, lange afdronk',
    photo_url: '/api/spirit-files/1AbCdEfGhIjKlMnOpQrStUvWxYz.webp',
    created_at: '2027-01-01T12:00:00Z',
    updated_at: '2027-01-01T12:00:00Z',
    ...overrides,
  };
}

describe('Spirits shared & validation helpers', () => {
  it('distinguishes purchase price vs expected price labels per status', () => {
    assert.equal(getStatusMeta('in_stock').priceLabel, 'Aankoopprijs (€)');
    assert.equal(getStatusMeta('tasted').priceLabel, 'Aankoopprijs (€)');
    assert.equal(getStatusMeta('wishlist').priceLabel, 'Richtprijs aankoop (€)');
  });

  it('computes totals per status and category accurately', () => {
    const items: Spirit[] = [
      makeSpirit({ id: '1', category: 'whisky', status: 'in_stock', price_eur: 75 }),
      makeSpirit({ id: '2', category: 'rum', status: 'in_stock', price_eur: 45.5 }),
      makeSpirit({ id: '3', category: 'whisky', status: 'tasted', price_eur: 60 }),
      makeSpirit({ id: '4', category: 'rum', status: 'wishlist', price_eur: 89.95 }),
    ];

    const s = computeSpiritsSummary(items);
    assert.equal(s.totalCount, 4);
    assert.equal(s.whiskyCount, 2);
    assert.equal(s.rumCount, 2);
    assert.equal(s.inStockCount, 2);
    assert.equal(s.inStockValueEur, 120.5);
    assert.equal(s.tastedCount, 1);
    assert.equal(s.tastedValueEur, 60);
    assert.equal(s.wishlistCount, 1);
    assert.equal(s.wishlistBudgetEur, 89.95);
  });

  it('validates input and clears fill_level when moving out of in_stock', () => {
    const res = parseSpiritInput({
      name: 'Diplomatico Reserva Exclusiva',
      category: 'rum',
      status: 'wishlist',
      fill_level: 'full',
      price_eur: '42,50',
      abv: '40,0',
      rating: '8,5',
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.value.fill_level, null);
      assert.equal(res.value.price_eur, 42.5);
      assert.equal(res.value.abv, 40);
      assert.equal(res.value.rating, 8.5);
    }

    const bad = parseSpiritInput({ name: '   ', category: 'whisky', status: 'in_stock' });
    assert.equal(bad.ok, false);
  });

  it('tracks removed Drive photo URL on patch and extracts Drive file ID', () => {
    const cur = makeSpirit();
    assert.equal(extractSpiritDriveFileId(cur.photo_url), '1AbCdEfGhIjKlMnOpQrStUvWxYz');
    assert.equal(extractSpiritDriveFileId('https://evil.example/a.webp'), null);

    const patched = applySpiritPatch(cur, { photo_url: null, status: 'tasted' });
    assert.equal(patched.ok, true);
    if (patched.ok) {
      assert.equal(patched.value.removedPhotoUrl, cur.photo_url);
      assert.equal(patched.value.input.fill_level, null);
    }
  });
});
