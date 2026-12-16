import {
  decodeDataUrl,
  imageVersion,
  publicBanner,
  publicHeroImageUrl,
} from '../src/storefront/public-images';

const jpeg = `data:image/jpeg;base64,${Buffer.from('jpeg-bytes').toString('base64')}`;

describe('public storefront images', () => {
  it('decodes image data URLs and rejects anything else', () => {
    expect(decodeDataUrl(jpeg)).toEqual({
      mime: 'image/jpeg',
      bytes: Buffer.from('jpeg-bytes'),
    });
    expect(decodeDataUrl('/banners/banner-shops.jpg')).toBeNull();
    expect(decodeDataUrl('data:text/html;base64,PGI+')).toBeNull();
    expect(decodeDataUrl(null)).toBeNull();
  });

  it('replaces an inline banner with a versioned URL', () => {
    expect(publicBanner('mir-igrushek', { imageDataUrl: jpeg })).toEqual({
      imageDataUrl: `/api/public/stores/mir-igrushek/banner?v=${imageVersion(jpeg)}`,
    });
    expect(publicBanner('shop', null)).toBeNull();
    expect(publicBanner('shop', { imageDataUrl: '/x.jpg' })).toEqual({
      imageDataUrl: '/x.jpg',
    });
  });

  it('changes the hero URL when the image changes', () => {
    const id = '00000000-0000-0000-0000-000000000001';
    const other = `data:image/jpeg;base64,${Buffer.from('other').toString('base64')}`;
    expect(publicHeroImageUrl(id, jpeg, 'mobile')).toMatch(
      new RegExp(
        `^/api/public/hero-slides/${id}/image/mobile\\?v=[0-9a-f]{12}$`,
      ),
    );
    expect(publicHeroImageUrl(id, jpeg, 'desktop')).not.toBe(
      publicHeroImageUrl(id, other, 'desktop'),
    );
  });
});
