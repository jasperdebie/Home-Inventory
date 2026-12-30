import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { fetchDriveRange } from '@/lib/drive';

// 4 MB blokken: groot genoeg om Drive-roundtrips laag te houden, klein genoeg voor snelle start & seek.
export const VIDEO_CHUNK_BYTES = 4 * 1024 * 1024;
const PREFETCH_AHEAD_CHUNKS = 2; // 8 MB automatisch vooruitbufferen op SSD
const DEFAULT_MAX_CACHE_MB = 1536; // 1,5 GB max schijfcache

const inFlight = new Map<string, Promise<Buffer>>();
let lastPruneMs = 0;

function cacheRootDir(): string {
  if (process.env.VIDEO_CACHE_DIR) return path.resolve(process.env.VIDEO_CACHE_DIR);
  return path.join(os.tmpdir(), 'home-inventory-video-cache');
}

function maxCacheBytes(): number {
  const mb = Number(process.env.VIDEO_CACHE_MAX_MB);
  const validMb = Number.isFinite(mb) && mb >= 64 ? mb : DEFAULT_MAX_CACHE_MB;
  return validMb * 1024 * 1024;
}

function safeId(fileId: string): string {
  return fileId.replace(/[^A-Za-z0-9_-]/g, '');
}

function chunkPath(fileId: string, chunkIndex: number): string {
  return path.join(cacheRootDir(), `${safeId(fileId)}__${chunkIndex}.bin`);
}

/** Ruimt oudste gecachete videochunks op zodra de totale schijfcache boven het maximum komt. */
async function maybePruneCache(): Promise<void> {
  const now = Date.now();
  if (now - lastPruneMs < 60_000) return;
  lastPruneMs = now;

  try {
    const dir = cacheRootDir();
    const names = await fs.readdir(dir);
    const stats = await Promise.all(
      names
        .filter((n) => n.endsWith('.bin'))
        .map(async (name) => {
          const full = path.join(dir, name);
          try {
            const st = await fs.stat(full);
            return { full, size: st.size, mtimeMs: st.mtimeMs };
          } catch {
            return null;
          }
        }),
    );

    const valid = stats.filter((s): s is { full: string; size: number; mtimeMs: number } => s !== null);
    let total = valid.reduce((sum, f) => sum + f.size, 0);
    const limit = maxCacheBytes();
    if (total <= limit) return;

    // Oudst geraakte chunks eerst verwijderen tot we onder 85% van het maximum zitten.
    const target = Math.floor(limit * 0.85);
    valid.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const file of valid) {
      if (total <= target) break;
      try {
        await fs.unlink(file.full);
        total -= file.size;
      } catch {
        // negeer
      }
    }
  } catch {
    // cache-map bestaat nog niet of is niet leesbaar
  }
}

/** Haalt één 4 MB-chunk uit lokale schijfcache, of laadt hem éénmalig van Google Drive. */
async function getChunk(fileId: string, chunkIndex: number, fileSize: number): Promise<Buffer> {
  const start = chunkIndex * VIDEO_CHUNK_BYTES;
  const end = Math.min(fileSize - 1, start + VIDEO_CHUNK_BYTES - 1);
  const key = `${fileId}:${chunkIndex}`;
  const filePath = chunkPath(fileId, chunkIndex);

  try {
    const cached = await fs.readFile(filePath);
    if (cached.length === end - start + 1) {
      // Touch mtime asynchroon voor LRU.
      const now = new Date();
      void fs.utimes(filePath, now, now).catch(() => {});
      return cached;
    }
  } catch {
    // cache miss
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const loader = (async () => {
    const buf = await fetchDriveRange(fileId, start, end);
    try {
      await fs.mkdir(cacheRootDir(), { recursive: true });
      const tmp = `${filePath}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
      await fs.writeFile(tmp, buf);
      await fs.rename(tmp, filePath);
      void maybePruneCache();
    } catch {
      // Schijfcache is optioneel; blijf gewoon doorstreamen als schrijven faalt.
    }
    return buf;
  })();

  inFlight.set(key, loader);
  try {
    return await loader;
  } finally {
    inFlight.delete(key);
  }
}

/**
 * Leest een exact byte-bereik [start..end] uit de lokale chunk-cache (of Drive),
 * en buffert op de achtergrond alvast de volgende 2 chunks (8 MB) vooruit op schijf.
 */
export async function readCachedVideoRange(
  fileId: string,
  fileSize: number,
  start: number,
  end: number,
): Promise<Buffer> {
  const firstChunk = Math.floor(start / VIDEO_CHUNK_BYTES);
  const lastChunk = Math.floor(end / VIDEO_CHUNK_BYTES);

  const slices: Buffer[] = [];
  for (let idx = firstChunk; idx <= lastChunk; idx++) {
    const chunkBuf = await getChunk(fileId, idx, fileSize);
    const chunkStart = idx * VIDEO_CHUNK_BYTES;
    const sliceStart = Math.max(0, start - chunkStart);
    const sliceEnd = Math.min(chunkBuf.length, end - chunkStart + 1);
    slices.push(chunkBuf.subarray(sliceStart, sliceEnd));
  }

  // Achtergrond read-ahead: laad de volgende 2 chunks alvast op SSD zodat de speler niet hapert.
  const totalChunks = Math.ceil(fileSize / VIDEO_CHUNK_BYTES);
  for (let ahead = 1; ahead <= PREFETCH_AHEAD_CHUNKS; ahead++) {
    const nextIdx = lastChunk + ahead;
    if (nextIdx >= totalChunks) break;
    void getChunk(fileId, nextIdx, fileSize).catch(() => {});
  }

  return slices.length === 1 ? slices[0] : Buffer.concat(slices);
}

/**
 * Warmt de eerste chunks (standaard 3 chunks = 12 MB) op de server alvast op voor directe start zonder haperingen.
 */
export async function prewarmVideoCache(fileId: string, fileSize: number, chunks = 3): Promise<number> {
  const totalChunks = Math.ceil(fileSize / VIDEO_CHUNK_BYTES);
  const count = Math.min(chunks, totalChunks);
  for (let i = 0; i < count; i++) {
    await getChunk(fileId, i, fileSize);
  }
  return count * VIDEO_CHUNK_BYTES;
}
