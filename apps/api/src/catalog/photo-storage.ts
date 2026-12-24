import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { createHash } from 'node:crypto';
import { normalizeProductPhoto } from './product-photo';

/**
 * New product photos live in Cloudflare R2. The photo columns keep a short
 * pointer ("r2:<key>") instead of the JPEG, so older photos stay in PostgreSQL
 * and both kinds pass through moderation and publication unchanged.
 * Stored JPEGs always start with FF D8, so a pointer cannot be mistaken for one.
 */
const POINTER = 'r2:';
const KEY = /^photos\/[0-9a-f-]{36}\/[0-9a-f]{64}\.jpg$/;
const TIMEOUT_MS = 8000;
const logger = new Logger('PhotoStorage');

function settings() {
  const endpoint = process.env.R2_ENDPOINT?.trim().replace(/\/+$/, '');
  const bucket = process.env.R2_PHOTOS_BUCKET?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;
  return {
    base: `${endpoint}/${bucket}/`,
    client: new AwsClient({
      accessKeyId,
      secretAccessKey,
      service: 's3',
      region: 'auto',
      retries: 0,
    }),
  };
}

async function store(shopId: string, jpeg: Buffer): Promise<Buffer> {
  const r2 = settings();
  if (!r2) return jpeg;
  const hash = createHash('sha256').update(jpeg).digest('hex');
  const key = `photos/${shopId.toLowerCase()}/${hash}.jpg`;
  try {
    const response = await r2.client.fetch(r2.base + key, {
      method: 'PUT',
      headers: { 'content-type': 'image/jpeg' },
      body: new Uint8Array(jpeg),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return Buffer.from(POINTER + key);
  } catch (error) {
    // Receiving goods must not stop because of R2: keep this photo in the DB.
    logger.error(
      `R2 upload failed, photo kept in PostgreSQL: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    return jpeg;
  }
}

/** Validates uploaded photos and returns the values to put in the photo columns. */
export async function saveProductPhotos(shopId: string, sources: string[]) {
  // Validate the whole album first, so a bad photo leaves nothing in R2.
  const album = await Promise.all(sources.map(normalizeProductPhoto));
  return Promise.all(album.map((jpeg) => store(shopId, jpeg)));
}

/** Turns a photo column value into JPEG bytes, wherever the photo is stored. */
export async function loadProductPhoto(stored: Buffer): Promise<Buffer> {
  if (stored.subarray(0, POINTER.length).toString('latin1') !== POINTER)
    return stored;
  const key = stored.subarray(POINTER.length).toString('latin1');
  const r2 = settings();
  try {
    if (!r2) throw new Error('R2 is not configured');
    if (!KEY.test(key)) throw new Error('Invalid photo key');
    const response = await r2.client.fetch(r2.base + key, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return bytes;
  } catch (error) {
    logger.error(
      `R2 read failed: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    throw new ServiceUnavailableException('Photo storage unavailable');
  }
}
