import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, QueryResult, QueryResultRow, types } from 'pg';

// NUMERIC (oid 1700) llega como string por defecto; lo convertimos a number
types.setTypeParser(1700, (v) => parseFloat(v));

export interface AuditContext {
  userId?: string;
  ip?: string;
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(config: ConfigService) {
    const url = config.get<string>('DATABASE_URL');
    this.pool = new Pool(
      // DATABASE_URL tiene prioridad; si está vacía se usan las variables DB_*
      url
        ? { 
          connectionString: url,
          ssl: { rejectUnauthorized: true },
          max: 5,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 10_000,
        }
        : {
            host: config.get('DB_HOST', 'localhost'),
            port: Number(config.get('DB_PORT', 5432)),
            database: config.get('DB_NAME'),
            user: config.get('DB_USER'),
            password: config.get('DB_PASSWORD'),
            max: 10,
            idleTimeoutMillis: 30_000,
          },  
    );
  }

  query<T extends QueryResultRow = any>(
    text: string,
    params: any[] = [],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  /**
   * Ejecuta `fn` dentro de una transacción y fija las variables de sesión
   * que lee el trigger fn_audit_log (app.current_user_id / app.current_ip).
   */
  async transaction<T>(
    fn: (client: PoolClient) => Promise<T>,
    ctx: AuditContext = {},
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `SELECT set_config('app.current_user_id', $1, true),
                set_config('app.current_ip', $2, true)`,
        [ctx.userId ?? '', ctx.ip ?? ''],
      );
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}