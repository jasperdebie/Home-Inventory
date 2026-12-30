// Gedeelde types en pure logica voor de module "Reisfilmpjes".
// Geen @/-imports en geen 'use client': API-routes, componenten én node:test laden dit bestand.
import { formatLongDate, isDateKey } from '../tasks/shared.ts';

export { formatLongDate, isDateKey };

export const TRAVEL_VIDEOS_FOLDER_ENV = 'GOOGLE_DRIVE_TRAVEL_VIDEOS_FOLDER_ID';
export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

export interface TravelVideo {
  id: string;
  fileName: string;
  title: string;
  customTitle: string | null;
  album: string;
  mimeType: string;
  sizeBytes: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  createdAt: string | null;
  tripDate: string | null;
  location: string | null;
  description: string | null;
  hasThumbnail: boolean;
}

export interface TravelVideosSnapshot {
  configured: boolean;
  albums: string[];
  videos: TravelVideo[];
  updatedAt: string;
}

export function isValidDriveFileId(id: unknown): id is string {
  return typeof id === 'string' && DRIVE_ID_PATTERN.test(id);
}

/** Zet een bestandsnaam (bv. "2025-07_Dolomieten_Drone.mp4") om in een nette standaardtitel. */
export function cleanVideoFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[a-z0-9]{2,5}$/i, '');
  const spaced = withoutExt.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced || fileName;
}

export function formatDurationMs(durationMs: number | null): string {
  if (durationMs === null || !Number.isFinite(durationMs) || durationMs <= 0) return '–';
  const totalSec = Math.round(durationMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '–';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2).replace('.', ',')} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${Math.round(mb)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function resolutionBadge(width: number | null, height: number | null): string | null {
  if (!width || !height) return null;
  const maxDim = Math.max(width, height);
  const minDim = Math.min(width, height);
  if (maxDim >= 3800 || minDim >= 2100) return '4K';
  if (maxDim >= 2500 || minDim >= 1400) return '2K';
  if (maxDim >= 1900 || minDim >= 1000) return '1080p';
  if (maxDim >= 1200 || minDim >= 700) return '720p';
  return `${width}×${height}`;
}

export function isVideoMimeOrName(mimeType: string, name: string): boolean {
  if (mimeType.toLowerCase().startsWith('video/')) return true;
  return /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(name);
}

/**
 * Parset een HTTP Range-header ("bytes=start-end") veilig en begrensd op `maxChunkBytes`,
 * zodat grote 4K-video's vloeiend per stuk gestreamd en gebufferd kunnen worden.
 */
export function parseHttpRange(
  rangeHeader: string | null,
  fileSize: number,
  maxChunkBytes: number,
): { start: number; end: number; isPartial: boolean } | 'invalid' {
  if (fileSize <= 0) return 'invalid';
  if (!rangeHeader) {
    return { start: 0, end: Math.min(fileSize - 1, maxChunkBytes - 1), isPartial: false };
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return 'invalid';

  const [, rawStart, rawEnd] = match;
  let start: number;
  let end: number;

  if (rawStart === '' && rawEnd !== '') {
    // Suffix range: laatste N bytes (vaak gebruikt door browsers om MP4 moov-atom te lezen).
    const suffix = Number(rawEnd);
    if (!Number.isInteger(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(0, fileSize - suffix);
    end = fileSize - 1;
  } else if (rawStart !== '') {
    start = Number(rawStart);
    if (!Number.isInteger(start) || start < 0 || start >= fileSize) return 'invalid';
    if (rawEnd !== '') {
      const requestedEnd = Number(rawEnd);
      if (!Number.isInteger(requestedEnd) || requestedEnd < start) return 'invalid';
      end = Math.min(fileSize - 1, requestedEnd, start + maxChunkBytes - 1);
    } else {
      end = Math.min(fileSize - 1, start + maxChunkBytes - 1);
    }
  } else {
    return 'invalid';
  }

  return { start, end, isPartial: true };
}

export type VideoSort = 'date_desc' | 'name_asc' | 'duration_desc';

function effectiveSortDate(v: TravelVideo): string {
  if (v.tripDate) return `${v.tripDate}T23:59:59Z`;
  return v.createdAt ?? '';
}

export function sortTravelVideos(videos: TravelVideo[], sort: VideoSort): TravelVideo[] {
  const copy = [...videos];
  if (sort === 'name_asc') {
    return copy.sort((a, b) => a.title.localeCompare(b.title, 'nl-BE'));
  }
  if (sort === 'duration_desc') {
    return copy.sort((a, b) => (b.durationMs ?? 0) - (a.durationMs ?? 0) || a.title.localeCompare(b.title, 'nl-BE'));
  }
  return copy.sort(
    (a, b) => effectiveSortDate(b).localeCompare(effectiveSortDate(a)) || a.title.localeCompare(b.title, 'nl-BE'),
  );
}

export function matchesVideoSearch(video: TravelVideo, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    video.title.toLowerCase().includes(q) ||
    video.fileName.toLowerCase().includes(q) ||
    video.album.toLowerCase().includes(q) ||
    (video.location ?? '').toLowerCase().includes(q) ||
    (video.description ?? '').toLowerCase().includes(q)
  );
}
