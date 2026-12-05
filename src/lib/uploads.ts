import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';

export const UPLOAD_URL_PREFIX = '/api/uploads/';
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const FILE_NAME_PATTERN = /^[0-9a-f-]{36}\.webp$/;

export function getUploadDir(): string {
  const dir = process.env.UPLOAD_DIR;
  if (!dir) {
    throw new Error('UPLOAD_DIR is niet ingesteld');
  }
  return path.resolve(dir);
}

export function isValidUploadFileName(name: string): boolean {
  return FILE_NAME_PATTERN.test(name);
}

/** Verkleint de afbeelding, bewaart ze als webp en geeft de API-URL terug. */
export async function saveImage(input: Buffer): Promise<string> {
  const dir = getUploadDir();
  await fs.mkdir(dir, { recursive: true });

  const output = await sharp(input)
    .rotate() // EXIF-oriëntatie van gsm-foto's toepassen
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  const fileName = `${randomUUID()}.webp`;
  await fs.writeFile(path.join(dir, fileName), output);
  return `${UPLOAD_URL_PREFIX}${fileName}`;
}

export async function readUpload(fileName: string): Promise<Buffer | null> {
  if (!isValidUploadFileName(fileName)) return null;
  try {
    return await fs.readFile(path.join(getUploadDir(), fileName));
  } catch {
    return null;
  }
}

/** Verwijdert het bestand, maar enkel als de URL naar een eigen upload verwijst. */
export async function deleteUploadByUrl(url: string | null | undefined): Promise<void> {
  if (!url || !url.startsWith(UPLOAD_URL_PREFIX)) return;
  const fileName = url.slice(UPLOAD_URL_PREFIX.length);
  if (!isValidUploadFileName(fileName)) return;
  try {
    await fs.unlink(path.join(getUploadDir(), fileName));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('Upload verwijderen mislukt', error);
    }
  }
}
