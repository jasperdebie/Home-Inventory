import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';

export const UPLOAD_URL_PREFIX = '/api/uploads/';
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const FILE_NAME_PATTERN = /^[0-9a-f-]{36}\.(webp|pdf)$/;

/** 'document' bewaart foto's groter en scherper, zodat kleine letters op een kassaticket leesbaar blijven. */
export type ImageProfile = 'default' | 'document';

const IMAGE_PROFILES: Record<ImageProfile, { size: number; quality: number }> = {
  default: { size: 1600, quality: 80 },
  document: { size: 2400, quality: 85 },
};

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

/** Verkleint de afbeelding en zet ze om naar webp. */
export async function processImage(input: Buffer, profile: ImageProfile = 'default'): Promise<Buffer> {
  const { size, quality } = IMAGE_PROFILES[profile];
  return sharp(input)
    .rotate() // EXIF-oriëntatie van gsm-foto's toepassen
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer();
}

/** Verkleint de afbeelding, bewaart ze als webp en geeft de API-URL terug. */
export async function saveImage(input: Buffer, profile: ImageProfile = 'default'): Promise<string> {
  const dir = getUploadDir();
  await fs.mkdir(dir, { recursive: true });
  const output = await processImage(input, profile);

  const fileName = `${randomUUID()}.webp`;
  await fs.writeFile(path.join(dir, fileName), output);
  return `${UPLOAD_URL_PREFIX}${fileName}`;
}

/** Controleert de inhoud, niet enkel het bestandstype dat de browser opgeeft. */
export function isPdf(input: Buffer): boolean {
  return input.subarray(0, 5).toString('latin1') === '%PDF-';
}

/** Bewaart een PDF ongewijzigd en geeft de API-URL terug. */
export async function savePdf(input: Buffer): Promise<string> {
  if (!isPdf(input)) throw new Error('Geen geldige PDF');
  const dir = getUploadDir();
  await fs.mkdir(dir, { recursive: true });
  const fileName = `${randomUUID()}.pdf`;
  await fs.writeFile(path.join(dir, fileName), input);
  return `${UPLOAD_URL_PREFIX}${fileName}`;
}

export function contentTypeFor(fileName: string): string {
  return fileName.endsWith('.pdf') ? 'application/pdf' : 'image/webp';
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
