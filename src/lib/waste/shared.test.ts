import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWasteActive,
  parseRecycleCollections,
  parseWasteSettingsInput,
  selectActiveWaste,
  selectUpcomingWaste,
  wasteDueLabel,
  wasteIcon,
  type RawRecycleCollection,
  type WasteCollection,
} from './shared.ts';

test('parseRecycleCollections filtert verplaatste en verwijderde ophalingen weg en bewaart vervangreden', () => {
  const raw: RawRecycleCollection[] = [
    {
      id: 'old',
      type: 'collection',
      timestamp: '2026-12-25T00:00:00.000Z',
      exception: { replacedBy: 'new' },
      fraction: { id: 'f-rest', name: { nl: 'Restafval' }, color: '#767676' },
    },
    {
      id: 'new',
      type: 'collection',
      timestamp: '2026-12-28T00:00:00.000Z',
      exception: { replaces: { id: 'old' }, reason: { name: { nl: 'Feestdag' } } },
      fraction: { id: 'f-rest', name: { nl: 'Restafval' }, colors: { base: '#767676' } },
    },
    {
      id: 'deleted',
      type: 'collection',
      timestamp: '2026-12-29T00:00:00.000Z',
      isDeleted: true,
      fraction: { id: 'f-pmd', name: { nl: 'PMD' }, color: '#66C3FA' },
    },
    {
      id: 'event',
      type: 'event',
      timestamp: '2026-12-29T00:00:00.000Z',
      fraction: { id: 'f-evt', name: { nl: 'Recyclagepark gesloten' } },
    },
    {
      id: 'dup1',
      type: 'collection',
      timestamp: '2026-12-31T00:00:00.000Z',
      fraction: { id: 'f-pap', name: { nl: 'Papier-karton' }, colors: { base: '#FEC91B' } },
    },
    {
      id: 'dup2',
      type: 'collection',
      timestamp: '2026-12-31T00:00:00.000Z',
      fraction: { id: 'f-pap', name: { nl: 'Papier-karton' }, colors: { base: '#FEC91B' } },
    },
  ];

  const parsed = parseRecycleCollections(raw);
  assert.deepEqual(parsed, [
    {
      date: '2026-12-28',
      fractionId: 'f-rest',
      fractionName: 'Restafval',
      color: '#767676',
      exceptionReason: 'Feestdag',
    },
    {
      date: '2026-12-31',
      fractionId: 'f-pap',
      fractionName: 'Papier-karton',
      color: '#FEC91B',
      exceptionReason: null,
    },
  ]);
});

test('isWasteActive toont dag voordien (hele dag) en ophaaldag vóór cutoff, maar niet als afgevinkt', () => {
  const item = { date: '2026-12-31', acknowledged: false };

  // 2 dagen voordien: nog niet
  assert.equal(isWasteActive(item, '2026-12-29', 18, 10), false);
  // Dag voordien (ochtend en avond): actief
  assert.equal(isWasteActive(item, '2026-12-30', 8, 10), true);
  assert.equal(isWasteActive(item, '2026-12-30', 22, 10), true);
  // Ophaaldag vóór 10u: actief
  assert.equal(isWasteActive(item, '2026-12-31', 9, 10), true);
  // Ophaaldag vanaf 10u: verdwenen
  assert.equal(isWasteActive(item, '2026-12-31', 10, 10), false);
  assert.equal(isWasteActive(item, '2026-12-31', 15, 10), false);
  // Dag nadien: niet actief
  assert.equal(isWasteActive(item, '2027-01-01', 7, 10), false);
  // Afgevinkt ("staat buiten"): nooit actief
  assert.equal(isWasteActive({ date: '2026-12-31', acknowledged: true }, '2026-12-30', 19, 10), false);
  assert.equal(isWasteActive({ date: '2026-12-31', acknowledged: true }, '2026-12-31', 7, 10), false);
});

test('selectActiveWaste sorteert vandaag vóór morgen en alfabetisch per dag', () => {
  const items: WasteCollection[] = [
    { date: '2026-12-31', fractionId: '2', fractionName: 'Restafval', color: '#767676', exceptionReason: null, acknowledged: false },
    { date: '2026-12-31', fractionId: '1', fractionName: 'Gft', color: '#AFCA0B', exceptionReason: null, acknowledged: false },
    { date: '2026-12-30', fractionId: '3', fractionName: 'PMD', color: '#66C3FA', exceptionReason: null, acknowledged: false },
    { date: '2026-12-30', fractionId: '4', fractionName: 'Glas', color: '#00AA00', exceptionReason: null, acknowledged: true },
  ];

  const active = selectActiveWaste(items, '2026-12-30', 8, 10);
  assert.deepEqual(
    active.map((c) => c.fractionName),
    ['PMD', 'Gft', 'Restafval'],
  );
});

test('selectUpcomingWaste filtert op venster vanaf vandaag', () => {
  const items: WasteCollection[] = [
    { date: '2026-12-28', fractionId: '1', fractionName: 'Oud', color: null, exceptionReason: null, acknowledged: false },
    { date: '2026-12-29', fractionId: '2', fractionName: 'Vandaag', color: null, exceptionReason: null, acknowledged: false },
    { date: '2027-01-12', fractionId: '3', fractionName: 'Dag 14', color: null, exceptionReason: null, acknowledged: false },
    { date: '2027-01-13', fractionId: '4', fractionName: 'Dag 15', color: null, exceptionReason: null, acknowledged: false },
  ];
  assert.deepEqual(
    selectUpcomingWaste(items, '2026-12-29', 14).map((c) => c.fractionName),
    ['Vandaag', 'Dag 14'],
  );
});

test('wasteDueLabel en wasteIcon', () => {
  assert.equal(wasteDueLabel('2026-12-29', '2026-12-29'), 'Vandaag opgehaald');
  assert.equal(wasteDueLabel('2026-12-30', '2026-12-29'), 'Morgen opgehaald');
  assert.equal(wasteDueLabel('2026-12-30', '2026-12-29', 'Feestdag'), 'Morgen opgehaald · Feestdag');
  assert.equal(wasteDueLabel('2026-12-31', '2026-12-29'), 'do 31 dec');

  assert.equal(wasteIcon('PMD'), '♻️');
  assert.equal(wasteIcon('Papier-karton'), '📦');
  assert.equal(wasteIcon('Gft'), '🌿');
  assert.equal(wasteIcon('Kerstbomen'), '🌿');
  assert.equal(wasteIcon('Glas'), '🍾');
  assert.equal(wasteIcon('Restafval'), '🗑️');
});

test('parseWasteSettingsInput valideert verplichte velden en cutoff-uur', () => {
  const ok = parseWasteSettingsInput({
    zipcode_id: '3000-24062',
    postal_code: '3000',
    city_name: 'Leuven',
    street_id: 'https://data.vlaanderen.be/id/straatnaam-34688',
    street_name: 'Bondgenotenlaan',
    house_number: '12',
    morning_cutoff_hour: 9,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.value.morning_cutoff_hour, 9);

  assert.equal(parseWasteSettingsInput({ zipcode_id: '3000-24062' }).ok, false);
  assert.equal(
    parseWasteSettingsInput({
      zipcode_id: '3000-24062',
      postal_code: '3000',
      city_name: 'Leuven',
      street_id: 's1',
      street_name: 'Straat',
      house_number: '1',
      morning_cutoff_hour: 25,
    }).ok,
    false,
  );
});
