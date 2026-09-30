import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesName } from './shared.ts';

test('matchesName: lege zoekterm vindt iedereen', () => {
  assert.equal(matchesName('Jan', ''), true);
  assert.equal(matchesName('Jan', '   '), true);
});

test('matchesName: deel van de naam, hoofdletterongevoelig', () => {
  assert.equal(matchesName('Marc Van Hecke', 'hecke'), true);
  assert.equal(matchesName('Marc Van Hecke', 'VAN'), true);
  assert.equal(matchesName('Marc Van Hecke', 'debie'), false);
});

test('matchesName: accenten maken niet uit, in beide richtingen', () => {
  assert.equal(matchesName('Hélène Dubois', 'helene'), true);
  assert.equal(matchesName('Helene Dubois', 'hélène'), true);
});

test('matchesName: spaties rond de zoekterm worden genegeerd', () => {
  assert.equal(matchesName('Eva Debie', '  eva '), true);
});
