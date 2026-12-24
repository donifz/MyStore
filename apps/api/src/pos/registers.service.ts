import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { DATABASE } from '../database';

const MAX_REGISTERS = 20;
export type RegisterView = {
  id: string;
  name: string;
  active: boolean;
  shift: { id: string; actorId: string; email: string } | null;
};

@Injectable()
export class RegistersService {
  constructor(@Inject(DATABASE) private readonly db: DataSource) {}

  /** The caller holds the shop row lock, so the first register is made once. */
  async ensureFirst(tx: EntityManager, shopId: string) {
    await tx.query(
      `INSERT INTO cash_registers(shop_id,name) SELECT $1,'Касса 1'
       WHERE NOT EXISTS(SELECT 1 FROM cash_registers WHERE shop_id=$1)`,
      [shopId],
    );
  }
  private locked<T>(shopId: string, work: (tx: EntityManager) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      await tx.query('SELECT id FROM shops WHERE id=$1 FOR UPDATE', [shopId]);
      await this.ensureFirst(tx, shopId);
      return work(tx);
    });
  }
  async list(shopId: string): Promise<RegisterView[]> {
    const read = (): Promise<any[]> =>
      this.db.query(
        `SELECT r.id,r.name,r.active,s.id shift_id,s.actor_id,u.email
         FROM cash_registers r
         LEFT JOIN cash_shifts s ON s.register_id=r.id AND s.closed_at IS NULL
         LEFT JOIN users u ON u.id=s.actor_id
         WHERE r.shop_id=$1 ORDER BY r.created_at,r.name`,
        [shopId],
      );
    let rows = await read();
    if (!rows.length) {
      await this.locked(shopId, async () => {});
      rows = await read();
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      active: r.active,
      shift: r.shift_id
        ? { id: r.shift_id, actorId: r.actor_id, email: r.email }
        : null,
    }));
  }
  private async unique<T>(work: Promise<T>) {
    try {
      return await work;
    } catch (e: any) {
      if (e.code === '23505')
        throw new ConflictException('Register name already used');
      throw e;
    }
  }
  private name(value: string) {
    const name = value.trim().replace(/\s+/g, ' ');
    if (!name) throw new BadRequestException('Register name required');
    return name;
  }
  async create(shopId: string, value: string) {
    const name = this.name(value);
    await this.unique(
      this.locked(shopId, async (tx) => {
        const [{ n }] = await tx.query(
          'SELECT count(*)::int n FROM cash_registers WHERE shop_id=$1',
          [shopId],
        );
        if (n >= MAX_REGISTERS)
          throw new ConflictException('Too many registers');
        await tx.query(
          'INSERT INTO cash_registers(shop_id,name,created_at) VALUES($1,$2,clock_timestamp())',
          [shopId, name],
        );
      }),
    );
    return this.list(shopId);
  }
  async update(shopId: string, id: string, value: string, active: boolean) {
    const name = this.name(value);
    await this.unique(
      this.locked(shopId, async (tx) => {
        const [row] = await tx.query(
          'SELECT id FROM cash_registers WHERE shop_id=$1 AND id=$2',
          [shopId, id],
        );
        if (!row) throw new NotFoundException('Register not found');
        if (!active) {
          const [state] = await tx.query(
            `SELECT EXISTS(SELECT 1 FROM cash_shifts WHERE register_id=$2 AND closed_at IS NULL) busy,
                    EXISTS(SELECT 1 FROM cash_registers WHERE shop_id=$1 AND id<>$2 AND active) others`,
            [shopId, id],
          );
          if (state.busy) throw new ConflictException('Register occupied');
          if (!state.others)
            throw new ConflictException('Last register must stay active');
        }
        await tx.query(
          'UPDATE cash_registers SET name=$3,active=$4 WHERE shop_id=$1 AND id=$2',
          [shopId, id, name, active],
        );
      }),
    );
    return this.list(shopId);
  }
}
