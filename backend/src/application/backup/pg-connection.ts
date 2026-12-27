import { createRequire } from 'node:module';

export interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<T>(sql: string, values?: unknown[]): Promise<{ rows: T[]; rowCount: number | null }>;
}

interface PgModule {
  Client: new (config: { connectionString: string }) => PgClient;
}

const { Client } = createRequire(__filename)('pg') as PgModule;

export function openPg(connectionString: string): PgClient {
  return new Client({ connectionString });
}
