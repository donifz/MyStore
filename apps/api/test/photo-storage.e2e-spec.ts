import request from 'supertest';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createApp } from '../src/app';
import { approveTestProduct, fixture, setup, teardown } from './helpers';

describe('product photos in R2', () => {
  let c: Awaited<ReturnType<typeof setup>>;
  let r2: Server;
  let failing = false;
  const objects = new Map<string, Buffer>();
  const saved = { ...process.env };
  const http = () => c.app.getHttpServer();
  const isJpeg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8;

  async function photo(background: string) {
    const bytes = await sharp({
      create: { width: 8, height: 8, channels: 3, background },
    })
      .jpeg()
      .toBuffer();
    return 'data:image/jpeg;base64,' + bytes.toString('base64');
  }
  function create(photoDataUrls: string[]) {
    return request(http())
      .post(`/shops/${fixture.shop}/variants`)
      .auth(c.owner, { type: 'bearer' })
      .set('Idempotency-Key', randomUUID())
      .send({ name: 'Фото', salePriceMinor: 15000, photoDataUrls });
  }
  const column = async (id: string): Promise<Buffer> =>
    (await c.db.query('SELECT photo_data FROM variants WHERE id=$1', [id]))[0]
      .photo_data;
  const read = (id: string, index = 0) =>
    request(http())
      .get(`/shops/${fixture.shop}/variants/${id}/photo?index=${index}`)
      .auth(c.owner, { type: 'bearer' });

  function enable() {
    const { port } = r2.address() as AddressInfo;
    process.env.R2_ENDPOINT = `http://127.0.0.1:${port}`;
    process.env.R2_PHOTOS_BUCKET = 'photos-test';
    process.env.R2_ACCESS_KEY_ID = 'test';
    process.env.R2_SECRET_ACCESS_KEY = 'test';
  }
  function disable() {
    for (const name of [
      'R2_ENDPOINT',
      'R2_PHOTOS_BUCKET',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
    ])
      delete process.env[name];
  }

  beforeAll(async () => {
    r2 = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        if (failing || !req.headers.authorization) {
          res.statusCode = failing ? 500 : 403;
          return res.end();
        }
        if (req.method === 'PUT') {
          objects.set(req.url!, Buffer.concat(chunks));
          return res.end();
        }
        const found = objects.get(req.url!);
        res.statusCode = found ? 200 : 404;
        res.end(found);
      });
    });
    await new Promise<void>((done) => r2.listen(0, '127.0.0.1', done));
    c = await setup(createApp);
  });
  beforeEach(() => {
    failing = false;
    objects.clear();
    enable();
  });
  afterAll(async () => {
    process.env = saved;
    await teardown(c);
    await new Promise((done) => r2.close(done));
  });

  it('stores new photos in R2 and serves both old and new ones', async () => {
    disable();
    const old = (await create([await photo('#e04a38')]).expect(201)).body;
    enable();
    const fresh = (
      await create([await photo('#286fcb'), await photo('#22aa55')]).expect(201)
    ).body;

    expect(isJpeg(await column(old.id))).toBe(true);
    expect((await column(fresh.id)).toString()).toMatch(
      new RegExp(`^r2:photos/${fixture.shop}/[0-9a-f]{64}\\.jpg$`),
    );
    expect(objects.size).toBe(2);
    expect(isJpeg((await read(old.id).expect(200)).body)).toBe(true);
    const first = (await read(fresh.id).expect(200)).body as Buffer;
    const second = (await read(fresh.id, 1).expect(200)).body as Buffer;
    expect(isJpeg(first)).toBe(true);
    expect(isJpeg(second)).toBe(true);
    expect(first.equals(second)).toBe(false);
  });

  it('serves an R2 photo to moderators and on the public storefront', async () => {
    const item = (await create([await photo('#286fcb')]).expect(201)).body;
    await c.db.query(
      'INSERT INTO platform_admins(user_id) VALUES($1) ON CONFLICT DO NOTHING',
      [fixture.owner],
    );
    const [revision] = await c.db.query(
      'SELECT id FROM product_publication_revisions WHERE variant_id=$1',
      [item.id],
    );
    const moderated = await request(http())
      .get(`/platform/admin/products/revisions/${revision.id}/photo`)
      .auth(c.owner, { type: 'bearer' })
      .expect(200);
    expect(isJpeg(moderated.body)).toBe(true);

    await approveTestProduct(c.db, item.id);
    await c.db.query('UPDATE variants SET published=true WHERE id=$1', [
      item.id,
    ]);
    const [shop] = await c.db
      .query('UPDATE shops SET published=true WHERE id=$1 RETURNING slug', [
        fixture.shop,
      ])
      .then((result: any) => result[0]);
    const shown = await request(http())
      .get(`/public/stores/${shop.slug}/products/${item.id}/photo`)
      .expect(200);
    expect(isJpeg(shown.body)).toBe(true);
  });

  it('keeps the photo in the database when R2 rejects the upload', async () => {
    failing = true;
    const item = (await create([await photo('#111111')]).expect(201)).body;
    expect(isJpeg(await column(item.id))).toBe(true);
    await read(item.id).expect(200);
  });

  it('reports unavailable storage and never sends the pointer', async () => {
    const item = (await create([await photo('#222222')]).expect(201)).body;
    failing = true;
    const response = await read(item.id).expect(503);
    expect(JSON.stringify(response.body)).not.toContain('r2:');
  });

  it('uploads nothing when one photo in the album is invalid', async () => {
    await create([
      await photo('#333333'),
      'data:image/jpeg;base64,AAAA',
    ]).expect(400);
    expect(objects.size).toBe(0);
  });
});
