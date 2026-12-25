import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cardStatus, cardYears, currentCardYear, formatCardList, hasCard, isValidCardYear,
  type Household, type HouseholdCard,
} from './shared.ts';

function hh(id: string, name: string, extra: Partial<Household> = {}): Household {
  return { id, name, street: null, house_number: null, postal_code: null, city: null, created_at: '', ...extra };
}

const households = [hh('b', 'Peeters'), hh('a', 'Janssens'), hh('c', 'De Smet')];
const cards: HouseholdCard[] = [
  { household_id: 'b', year: 2026 },
  { household_id: 'a', year: 2025 },
  { household_id: 'c', year: 2026 },
];

test('currentCardYear is het kalenderjaar', () => {
  assert.equal(currentCardYear(new Date(2026, 11, 25)), 2026);
  assert.equal(currentCardYear(new Date(2027, 0, 1)), 2027);
});

test('isValidCardYear', () => {
  assert.equal(isValidCardYear(2026), true);
  assert.equal(isValidCardYear(1999), false);
  assert.equal(isValidCardYear(2026.5), false);
  assert.equal(isValidCardYear('2026'), false);
});

test('hasCard kijkt naar huishouden én jaar', () => {
  assert.equal(hasCard(cards, 'b', 2026), true);
  assert.equal(hasCard(cards, 'b', 2025), false);
  assert.equal(hasCard(cards, 'a', 2026), false);
});

test('cardStatus verdeelt en sorteert op naam', () => {
  const { received, missing } = cardStatus(households, cards, 2026);
  assert.deepEqual(received.map((h) => h.name), ['De Smet', 'Peeters']);
  assert.deepEqual(missing.map((h) => h.name), ['Janssens']);
});

test('cardStatus: een nieuw jaar begint leeg', () => {
  const { received, missing } = cardStatus(households, cards, 2027);
  assert.equal(received.length, 0);
  assert.equal(missing.length, 3);
});

test('cardYears: nieuwste eerst, huidige jaar altijd aanwezig', () => {
  assert.deepEqual(cardYears(cards, new Date(2026, 5, 1)), [2026, 2025]);
  assert.deepEqual(cardYears(cards, new Date(2027, 0, 2)), [2027, 2026, 2025]);
  assert.deepEqual(cardYears([], new Date(2026, 5, 1)), [2026]);
});

test('formatCardList: met en zonder adres', () => {
  const list = formatCardList(
    [hh('a', 'Janssens', { street: 'Kerkstraat', house_number: '12', postal_code: '9000', city: 'Gent' }), hh('b', 'Peeters')],
    2026,
  );
  assert.equal(list, 'Kerstkaartjes 2026 (2)\nJanssens – Kerkstraat 12, 9000 Gent\nPeeters');
});
