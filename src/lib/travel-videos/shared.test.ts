import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanVideoFileName,
  formatBytes,
  formatDurationMs,
  isVideoMimeOrName,
  matchesVideoSearch,
  parseHttpRange,
  resolutionBadge,
  sortTravelVideos,
  type TravelVideo,
} from './shared.ts';
import { parseTravelVideoMetaInput } from './validate.ts';

function sampleVideo(overrides: Partial<TravelVideo> = {}): TravelVideo {
  return {
    id: '1AbCdEfGhIjKlMnOpQrStUv',
    fileName: '2025-07_Dolomieten_Drone.mp4',
    title: 'Dolomieten Zonsopgang',
    customTitle: 'Dolomieten Zonsopgang',
    album: 'Italië 2025',
    mimeType: 'video/mp4',
    sizeBytes: 512 * 1024 * 1024,
    durationMs: 185_000,
    width: 3840,
    height: 2160,
    createdAt: '2025-07-18T12:00:00Z',
    tripDate: '2025-07-15',
    location: 'Seceda, Italië',
    description: 'Prachtig uitzicht na de wandeling',
    hasThumbnail: true,
    ...overrides,
  };
}

test('cleanVideoFileName, formatDurationMs, formatBytes & resolutionBadge format metadata cleanly', () => {
  assert.equal(cleanVideoFileName('2025-07_Dolomieten_Drone.mp4'), '2025-07 Dolomieten Drone');
  assert.equal(formatDurationMs(185_000), '3:05');
  assert.equal(formatDurationMs(3_725_000), '1:02:05');
  assert.equal(formatDurationMs(null), '–');
  assert.equal(formatBytes(450 * 1024 * 1024), '450 MB');
  assert.equal(formatBytes(1.5 * 1024 * 1024 * 1024), '1,50 GB');
  assert.equal(resolutionBadge(3840, 2160), '4K');
  assert.equal(resolutionBadge(1920, 1080), '1080p');
  assert.equal(isVideoMimeOrName('video/mp4', 'test.bin'), true);
  assert.equal(isVideoMimeOrName('application/octet-stream', 'clip.MOV'), true);
  assert.equal(isVideoMimeOrName('image/jpeg', 'photo.jpg'), false);
});

test('parseHttpRange parses open, bounded and suffix ranges while capping chunk size', () => {
  const fileSize = 50_000_000; // 50 MB
  const maxChunk = 4_000_000; // 4 MB

  assert.deepEqual(parseHttpRange('bytes=0-', fileSize, maxChunk), {
    start: 0,
    end: 3_999_999,
    isPartial: true,
  });

  assert.deepEqual(parseHttpRange('bytes=1000-2000', fileSize, maxChunk), {
    start: 1000,
    end: 2000,
    isPartial: true,
  });

  // Suffix range (bv. browser leest MP4 moov-atom aan het einde)
  assert.deepEqual(parseHttpRange('bytes=-1000', fileSize, maxChunk), {
    start: 49_999_000,
    end: 49_999_999,
    isPartial: true,
  });

  assert.equal(parseHttpRange('bytes=99999999-', fileSize, maxChunk), 'invalid');
  assert.equal(parseHttpRange('items=0-10', fileSize, maxChunk), 'invalid');
});

test('sortTravelVideos, matchesVideoSearch & parseTravelVideoMetaInput work cleanly', () => {
  const v1 = sampleVideo({ id: 'a', title: 'Oud', tripDate: '2024-08-01', durationMs: 600_000 });
  const v2 = sampleVideo({ id: 'b', title: 'Nieuw', tripDate: '2026-06-10', durationMs: 120_000 });

  assert.deepEqual(
    sortTravelVideos([v1, v2], 'date_desc').map((v) => v.title),
    ['Nieuw', 'Oud'],
  );
  assert.deepEqual(
    sortTravelVideos([v1, v2], 'duration_desc').map((v) => v.title),
    ['Oud', 'Nieuw'],
  );

  assert.equal(matchesVideoSearch(v1, 'seceda'), true);
  assert.equal(matchesVideoSearch(v1, 'noorwegen'), false);

  const okMeta = parseTravelVideoMetaInput({
    title: '  Zomer in Italië ',
    trip_date: '2025-07-15',
    location: 'Dolomieten',
    description: 'Mooie tocht',
  });
  assert.equal(okMeta.ok, true);
  if (okMeta.ok) assert.equal(okMeta.value.title, 'Zomer in Italië');

  const badDate = parseTravelVideoMetaInput({ trip_date: '15-07-2025' });
  assert.equal(badDate.ok, false);
});
