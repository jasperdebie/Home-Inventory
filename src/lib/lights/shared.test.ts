import test from 'node:test';
import assert from 'node:assert/strict';
import {
  brightnessToPct,
  isAllowedLightEntityId,
  isAllowedSceneEntityId,
  pctToBrightness,
  prettifyRoomName,
  roomIcon,
  shortSceneName,
} from './shared.ts';

test('brightness conversions clamp and round cleanly between 1..100% and 0..255', () => {
  assert.equal(brightnessToPct(255), 100);
  assert.equal(brightnessToPct(128), 50);
  assert.equal(brightnessToPct(null), null);
  assert.equal(pctToBrightness(100), 255);
  assert.equal(pctToBrightness(50), 128);
  assert.equal(pctToBrightness(150), 255);
});

test('prettifyRoomName, roomIcon & shortSceneName format Hue names cleanly', () => {
  assert.equal(prettifyRoomName('living room'), 'Living');
  assert.equal(prettifyRoomName('kitchen'), 'Keuken');
  assert.equal(prettifyRoomName('bureau'), 'Bureau');
  assert.equal(roomIcon('Keuken'), '🍳');
  assert.equal(roomIcon('Achtertuin'), '🌿');
  assert.equal(roomIcon('Fitnessruimte'), '🏋️');
  assert.equal(shortSceneName('Beneden Ontspannen', 'Beneden'), 'Ontspannen');
  assert.equal(shortSceneName('Slaapkamer Nachtlampje', 'Slaapkamer'), 'Nachtlampje');
});

test('entity ID validators accept only safe HA light and scene IDs', () => {
  assert.equal(isAllowedLightEntityId('light.bureau_bureau'), true);
  assert.equal(isAllowedLightEntityId('switch.something'), false);
  assert.equal(isAllowedLightEntityId('light.bad-id!'), false);
  assert.equal(isAllowedSceneEntityId('scene.beneden_ontspannen'), true);
  assert.equal(isAllowedSceneEntityId('light.beneden'), false);
});
