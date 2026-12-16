import { createHash } from 'node:crypto';

/**
 * Hero slides and store banners are stored as base64 data URLs. Sending them
 * inline made the storefront home page HTML ~1.5 MB (each image appears in the
 * markup and again in the React payload). Public responses carry short,
 * versioned URLs instead; the bytes are served by cacheable image endpoints.
 */

export function isDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:');
}

export function imageVersion(dataUrl: string) {
  return createHash('sha1').update(dataUrl).digest('hex').slice(0, 12);
}

export function decodeDataUrl(
  value: unknown,
): { mime: string; bytes: Buffer } | null {
  if (!isDataUrl(value)) return null;
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.*)$/is.exec(value);
  if (!match) return null;
  return {
    mime: match[1].toLowerCase(),
    bytes: Buffer.from(match[2], 'base64'),
  };
}

export function publicHeroImageUrl(
  id: string,
  dataUrl: string,
  variant: 'desktop' | 'mobile',
) {
  return `/api/public/hero-slides/${id}/image/${variant}?v=${imageVersion(dataUrl)}`;
}

export function publicBannerUrl(slug: string, dataUrl: string) {
  return `/api/public/stores/${encodeURIComponent(slug)}/banner?v=${imageVersion(dataUrl)}`;
}

export function publicBanner(slug: string, banner: unknown) {
  if (!banner || typeof banner !== 'object') return null;
  const imageDataUrl = (banner as { imageDataUrl?: unknown }).imageDataUrl;
  if (!isDataUrl(imageDataUrl)) return banner;
  return { ...banner, imageDataUrl: publicBannerUrl(slug, imageDataUrl) };
}

export const PUBLIC_IMAGE_CACHE = 'public, max-age=31536000, immutable';
