import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBirthday, splitBirthday } from './shared.ts';

test('buildBirthday: met jaar', () => {
  assert.deepEqual(buildBirthday({ day: 5, month: 3, year: 1987 }), {
    birthday: '1987-03-05',
    birthday_has_year: true,
  });
});

test('buildBirthday: zonder jaar blijft de datum bewaard met placeholderjaar', () => {
  assert.deepEqual(buildBirthday({ day: 14, month: 11, year: null }), {
    birthday: '2000-11-14',
    birthday_has_year: false,
  });
});

test('buildBirthday: 29 februari zonder jaar kan', () => {
  assert.equal(buildBirthday({ day: 29, month: 2, year: null })?.birthday, '2000-02-29');
});

test('buildBirthday: ongeldige datums worden geweigerd', () => {
  assert.equal(buildBirthday({ day: 31, month: 4, year: null }), null);
  assert.equal(buildBirthday({ day: 29, month: 2, year: 2023 }), null);
  assert.equal(buildBirthday({ day: 10, month: 13, year: null }), null);
  assert.equal(buildBirthday({ day: 10, month: 5, year: 87 }), null);
});

test('splitBirthday: jaar is null als het onbekend is', () => {
  assert.deepEqual(splitBirthday('2000-11-14', false), { day: 14, month: 11, year: null });
  assert.deepEqual(splitBirthday('1987-03-05', true), { day: 5, month: 3, year: 1987 });
  assert.equal(splitBirthday(null, true), null);
});
