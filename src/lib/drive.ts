// Minimale Google Drive-client (enkel fetch, geen extra dependencies).
// Authenticatie: OAuth2 refresh token van het Google-account dat de map bezit.
// Scope `drive` (nodig om in een bestaande map te mogen schrijven); zie scripts/drive-auth.mjs.

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is niet ingesteld`);
  return value;
}

export function isDriveConfigured(folderEnvVar = 'GOOGLE_DRIVE_FOLDER_ID'): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN &&
      process.env[folderEnvVar],
  );
}

let cached: { token: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env('GOOGLE_DRIVE_CLIENT_ID'),
      client_secret: env('GOOGLE_DRIVE_CLIENT_SECRET'),
      refresh_token: env('GOOGLE_DRIVE_REFRESH_TOKEN'),
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`Google-aanmelding mislukt (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

/** Bewaart een bestand in de opgegeven Drive-map (standaard GOOGLE_DRIVE_FOLDER_ID) en geeft het Drive-bestands-ID terug. */
export async function uploadToDrive(
  name: string,
  mimeType: string,
  data: Buffer,
  folderId?: string,
): Promise<string> {
  const token = await accessToken();
  const targetFolderId = folderId ?? env('GOOGLE_DRIVE_FOLDER_ID');
  const boundary = `inv${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  const metadata = JSON.stringify({ name, parents: [targetFolderId] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    data,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const res = await fetch(`${UPLOAD_URL}?uploadType=multipart&fields=id&supportsAllDrives=true`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: new Uint8Array(body),
  });
  if (!res.ok) throw new Error(`Uploaden naar Drive mislukt (${res.status}): ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

/** Leest een bestand uit Drive, of null als het niet (meer) bestaat. */
export async function downloadFromDrive(fileId: string): Promise<Buffer | null> {
  const token = await accessToken();
  const res = await fetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Lezen uit Drive mislukt (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/** Verwijdert een bestand uit Drive; een bestand dat al weg is telt als gelukt. */
export async function deleteFromDrive(fileId: string): Promise<void> {
  const token = await accessToken();
  const res = await fetch(`${FILES_URL}/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`Verwijderen uit Drive mislukt (${res.status})`);
}

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  parents?: string[];
  videoMediaMetadata?: {
    width?: number;
    height?: number;
    durationMillis?: string;
  };
}

const LIST_FIELDS =
  'nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,thumbnailLink,parents,videoMediaMetadata)';

/** Lijst alle bestanden en submappen in een Google Drive-map op. */
export async function listDriveFolder(folderId: string): Promise<DriveFileMeta[]> {
  const token = await accessToken();
  const results: DriveFileMeta[] = [];
  let pageToken: string | undefined;

  do {
    const q = `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`;
    const params = new URLSearchParams({
      q,
      fields: LIST_FIELDS,
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      orderBy: 'createdTime desc',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(`${FILES_URL}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Drive-map lezen mislukt (${res.status})`);
    const body = (await res.json()) as { files?: DriveFileMeta[]; nextPageToken?: string };
    if (Array.isArray(body.files)) results.push(...body.files);
    pageToken = body.nextPageToken;
  } while (pageToken && results.length < 1000);

  return results;
}

/** Haalt metadata van één bestand in Google Drive op, of null als het niet bestaat. */
export async function getDriveFileMeta(fileId: string): Promise<DriveFileMeta | null> {
  const token = await accessToken();
  const fields = 'id,name,mimeType,size,createdTime,modifiedTime,thumbnailLink,parents,videoMediaMetadata';
  const res = await fetch(
    `${FILES_URL}/${encodeURIComponent(fileId)}?fields=${encodeURIComponent(fields)}&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Drive-metadata lezen mislukt (${res.status})`);
  return (await res.json()) as DriveFileMeta;
}

/** Leest een exact byte-bereik (inclusief start en end) uit Google Drive voor vlotte video-buffering. */
export async function fetchDriveRange(fileId: string, start: number, end: number): Promise<Buffer> {
  const token = await accessToken();
  const res = await fetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Range: `bytes=${start}-${end}`,
    },
    cache: 'no-store',
  });
  if (!res.ok && res.status !== 206) {
    throw new Error(`Drive range lezen mislukt (${res.status})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/** Opent een streaming response naar het volledige bestand in Google Drive (voor downloads zonder RAM-piek). */
export async function openDriveDownloadStream(fileId: string): Promise<Response> {
  const token = await accessToken();
  return fetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

/** Haalt een Google Drive-thumbnail op met betere resolutie. */
export async function fetchDriveThumbnail(thumbnailLink: string): Promise<{ data: Buffer; contentType: string } | null> {
  const token = await accessToken();
  // Verhoog standaard =s220 naar =s640 voor scherpe kaarten.
  const hiResUrl = thumbnailLink.replace(/=s\d+(-[a-z0-9]+)?$/i, '=s640');
  const res = await fetch(hiResUrl, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  return { data: Buffer.from(await res.arrayBuffer()), contentType };
}
