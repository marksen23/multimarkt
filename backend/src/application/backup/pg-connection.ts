import { createRequire } from 'node:module';

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<T>(sql: string): Promise<{ rows: T[] }>;
}

interface PgModule {
  Client: new (config: { connectionString: string }) => PgClient;
}

const { Client } = createRequire(__filename)('pg') as PgModule;

export function openPg(connectionString: string): PgClient {
  return new Client({ connectionString });
}
