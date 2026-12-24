import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DATABASE } from '../database';
import { loadProductPhoto } from '../catalog/photo-storage';

@Injectable()
export class ProductModerationService {
  constructor(@Inject(DATABASE) private readonly db: DataSource) {}

  async list(page: number, pageSize: number, query = '') {
    const filter = query.trim();
    const where = filter
      ? `WHERE r.status='pending'
         AND (r.name ILIKE $1 OR s.name ILIKE $1 OR COALESCE(r.category, '') ILIKE $1)`
      : "WHERE r.status='pending'";
    const params = filter ? [`%${filter}%`] : [];
    const [count] = await this.db.query(
      `SELECT count(*)::int total
       FROM product_publication_revisions r
       JOIN shops s ON s.id=r.shop_id
       ${where}`,
      params,
    );
    const items = await this.db.query(
      `SELECT r.id revision_id,r.variant_id,r.shop_id,r.name,r.description,r.category,r.subcategory,
              (r.photo_data IS NOT NULL) has_photo,r.created_at,s.name shop_name,
              (p.variant_id IS NOT NULL) has_publication
       FROM product_publication_revisions r JOIN shops s ON s.id=r.shop_id
       LEFT JOIN product_publications p ON p.variant_id=r.variant_id
       ${where}
       ORDER BY r.created_at DESC,r.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    return { items, total: count.total, page, pageSize };
  }

  async detail(id: string) {
    const [r] = await this.db.query(
      `SELECT r.id revision_id,r.variant_id,r.shop_id,r.name,r.description,r.category,r.subcategory,
         (r.photo_data IS NOT NULL) has_photo,r.status,r.reason,r.created_at,s.name shop_name,
         p.name approved_name,p.description approved_description,p.category approved_category,
         (p.photo_data IS NOT NULL) approved_has_photo
       FROM product_publication_revisions r JOIN shops s ON s.id=r.shop_id
       LEFT JOIN product_publications p ON p.variant_id=r.variant_id WHERE r.id=$1`,
      [id],
    );
    if (!r) throw new NotFoundException();
    return r;
  }

  async photo(id: string, approved: boolean) {
    const [r] = await this.db.query(
      approved
        ? 'SELECT p.photo_data FROM product_publication_revisions r JOIN product_publications p ON p.variant_id=r.variant_id WHERE r.id=$1'
        : 'SELECT photo_data FROM product_publication_revisions WHERE id=$1',
      [id],
    );
    if (!r?.photo_data) throw new NotFoundException();
    return loadProductPhoto(r.photo_data);
  }

  async decide(
    id: string,
    actor: string,
    decision: 'approved' | 'rejected',
    reason?: string,
  ) {
    const clean = (reason ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    if (decision === 'rejected' && (!clean || clean.length > 500))
      throw new BadRequestException('Rejection reason required');
    return this.db.transaction(async (tx) => {
      // Lock the variant before the revision, matching the seller edit path.
      const [target] = await tx.query(
        'SELECT variant_id FROM product_publication_revisions WHERE id=$1',
        [id],
      );
      if (!target) throw new NotFoundException();
      const [variant] = await tx.query(
        'SELECT id FROM variants WHERE id=$1 FOR UPDATE',
        [target.variant_id],
      );
      if (!variant) throw new NotFoundException();
      const [r] = await tx.query(
        'SELECT * FROM product_publication_revisions WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (r.status !== 'pending')
        throw new ConflictException('Revision already decided');
      if (decision === 'approved')
        await tx.query(
          `INSERT INTO product_publications(variant_id,shop_id,name,description,category,subcategory,photo_data,photo_album,attributes)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT(variant_id) DO UPDATE SET name=excluded.name,description=excluded.description,
           category=excluded.category,subcategory=excluded.subcategory,photo_data=excluded.photo_data,photo_album=excluded.photo_album,attributes=excluded.attributes,approved_at=now()`,
          [
            r.variant_id,
            r.shop_id,
            r.name,
            r.description,
            r.category,
            r.subcategory,
            r.photo_data,
            r.photo_album,
            JSON.stringify(r.attributes || {}),
          ],
        );
      await tx.query(
        'UPDATE product_publication_revisions SET status=$2,decided_by=$3,reason=$4,decided_at=now() WHERE id=$1',
        [id, decision, actor, clean || null],
      );
      return { id, status: decision };
    });
  }

  async batchDecide(
    ids: string[],
    actor: string,
    decision: 'approved' | 'rejected',
    reason?: string,
  ) {
    const clean = (reason ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    if (decision === 'rejected' && (!clean || clean.length > 500)) {
      throw new BadRequestException('Rejection reason required');
    }
    const results: { id: string; status: string }[] = [];
    for (const id of ids) {
      try {
        const res = await this.decide(id, actor, decision, clean);
        results.push(res);
      } catch {
        // If an item is already decided or not found, continue with the remaining items
      }
    }
    return { count: results.length, items: results };
  }

  async audit(page: number, pageSize: number) {
    const items = await this.db.query(
      `SELECT * FROM (
         SELECT 'partner' kind,application_id entity_id,status,actor_id,reason,created_at FROM partner_application_events WHERE actor_id IS NOT NULL
         UNION ALL
         SELECT 'product' kind,variant_id entity_id,status,decided_by actor_id,reason,decided_at created_at
         FROM product_publication_revisions WHERE decided_by IS NOT NULL
       ) audit ORDER BY created_at DESC,entity_id LIMIT $1 OFFSET $2`,
      [pageSize, (page - 1) * pageSize],
    );
    return { items, page, pageSize };
  }
}
