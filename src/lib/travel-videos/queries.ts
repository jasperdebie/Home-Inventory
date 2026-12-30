import { sql } from '@/lib/db';
import {
  getDriveFileMeta,
  isDriveConfigured,
  listDriveFolder,
  type DriveFileMeta,
} from '@/lib/drive';
import {
  cleanVideoFileName,
  DRIVE_FOLDER_MIME,
  isVideoMimeOrName,
  TRAVEL_VIDEOS_FOLDER_ENV,
  type TravelVideo,
  type TravelVideosSnapshot,
} from '@/lib/travel-videos/shared';

interface MetaRow {
  drive_file_id: string;
  title: string | null;
  trip_date: string | null;
  location: string | null;
  description: string | null;
}

interface CatalogCacheEntry {
  fetchedAt: number;
  albums: string[];
  rawVideos: { file: DriveFileMeta; album: string }[];
  byId: Map<string, DriveFileMeta>;
}

const CATALOG_TTL_MS = 2 * 60 * 1000;
let catalogCache: CatalogCacheEntry | null = null;

async function loadDriveCatalog(fresh = false): Promise<CatalogCacheEntry> {
  const now = Date.now();
  if (!fresh && catalogCache && now - catalogCache.fetchedAt < CATALOG_TTL_MS) {
    return catalogCache;
  }

  const rootId = process.env[TRAVEL_VIDEOS_FOLDER_ENV]!;
  const rootEntries = await listDriveFolder(rootId);

  const folders = rootEntries
    .filter((f) => f.mimeType === DRIVE_FOLDER_MIME)
    .sort((a, b) => b.name.localeCompare(a.name, 'nl-BE'));
  const rootVideos = rootEntries.filter((f) => f.mimeType !== DRIVE_FOLDER_MIME && isVideoMimeOrName(f.mimeType, f.name));

  const subResults = await Promise.all(
    folders.map(async (folder) => {
      const children = await listDriveFolder(folder.id);
      const vids = children.filter((c) => c.mimeType !== DRIVE_FOLDER_MIME && isVideoMimeOrName(c.mimeType, c.name));
      return { album: folder.name, videos: vids };
    }),
  );

  const rawVideos: { file: DriveFileMeta; album: string }[] = [];
  const byId = new Map<string, DriveFileMeta>();
  const albumSet = new Set<string>();

  for (const sub of subResults) {
    if (sub.videos.length > 0) albumSet.add(sub.album);
    for (const file of sub.videos) {
      if (byId.has(file.id)) continue;
      byId.set(file.id, file);
      rawVideos.push({ file, album: sub.album });
    }
  }

  const generalAlbum = folders.length > 0 ? 'Losse filmpjes' : 'Reisfilmpjes';
  if (rootVideos.length > 0) albumSet.add(generalAlbum);
  for (const file of rootVideos) {
    if (byId.has(file.id)) continue;
    byId.set(file.id, file);
    rawVideos.push({ file, album: generalAlbum });
  }

  catalogCache = {
    fetchedAt: now,
    albums: Array.from(albumSet),
    rawVideos,
    byId,
  };
  return catalogCache;
}

async function loadMetaMap(): Promise<Map<string, MetaRow>> {
  const map = new Map<string, MetaRow>();
  try {
    const rows = await sql<MetaRow[]>`
      SELECT drive_file_id, title, trip_date::text AS trip_date, location, description
      FROM travel_video_meta
    `;
    for (const r of rows) map.set(r.drive_file_id, r);
  } catch {
    // Tabel bestaat mogelijk nog niet vóór migratie 037 — video's uit Drive werken dan alsnog gewoon!
  }
  return map;
}

export async function findTravelVideosSnapshot(fresh = false): Promise<TravelVideosSnapshot> {
  if (!isDriveConfigured(TRAVEL_VIDEOS_FOLDER_ENV)) {
    return { configured: false, albums: [], videos: [], updatedAt: new Date().toISOString() };
  }

  const [catalog, metaMap] = await Promise.all([loadDriveCatalog(fresh), loadMetaMap()]);

  const videos: TravelVideo[] = catalog.rawVideos.map(({ file, album }) => {
    const meta = metaMap.get(file.id);
    const sizeBytes = Number(file.size ?? 0) || 0;
    const durMs = file.videoMediaMetadata?.durationMillis ? Number(file.videoMediaMetadata.durationMillis) : null;
    const width = typeof file.videoMediaMetadata?.width === 'number' ? file.videoMediaMetadata.width : null;
    const height = typeof file.videoMediaMetadata?.height === 'number' ? file.videoMediaMetadata.height : null;

    return {
      id: file.id,
      fileName: file.name,
      title: meta?.title?.trim() || cleanVideoFileName(file.name),
      customTitle: meta?.title ?? null,
      album,
      mimeType: file.mimeType || 'video/mp4',
      sizeBytes,
      durationMs: durMs !== null && Number.isFinite(durMs) ? durMs : null,
      width,
      height,
      createdAt: file.createdTime ?? file.modifiedTime ?? null,
      tripDate: meta?.trip_date ?? null,
      location: meta?.location ?? null,
      description: meta?.description ?? null,
      hasThumbnail: Boolean(file.thumbnailLink),
    };
  });

  return {
    configured: true,
    albums: catalog.albums,
    videos,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Geeft de Drive-metadata van een toegestane reisvideo terug (enkel bestanden binnen de reisfilmpjes-map!).
 */
export async function findAuthorizedDriveVideo(fileId: string): Promise<DriveFileMeta | null> {
  if (!isDriveConfigured(TRAVEL_VIDEOS_FOLDER_ENV)) return null;
  const catalog = await loadDriveCatalog(false);
  const existing = catalog.byId.get(fileId);
  if (existing) return existing;

  // Probeer 1x vers op te halen als het filmpje net toegevoegd is.
  const freshCatalog = await loadDriveCatalog(true);
  const found = freshCatalog.byId.get(fileId);
  if (found) return found;

  // Extra vangnet: check directe parent tegen rootFolderId.
  const meta = await getDriveFileMeta(fileId);
  if (meta && meta.parents?.includes(process.env[TRAVEL_VIDEOS_FOLDER_ENV]!)) {
    return meta;
  }
  return null;
}

export function invalidateTravelVideosCatalog(): void {
  catalogCache = null;
}
