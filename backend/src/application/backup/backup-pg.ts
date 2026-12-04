export interface PgProcess {
  env: NodeJS.ProcessEnv;
  database: string;
}

/**
 * Passwort nur in der Umgebung, nicht in der Argumentliste. pg_dump
 * zeigt Argumente sonst in der Prozessliste.
 */
export function pgProcessEnv(databaseUrl: string, base: NodeJS.ProcessEnv = process.env): PgProcess {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL ist keine gültige Adresse.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL muss mit postgres:// beginnen.');
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database) throw new Error('DATABASE_URL nennt keine Datenbank.');

  const env: NodeJS.ProcessEnv = { ...base };
  env.PGHOST = url.hostname;
  env.PGPORT = url.port || '5432';
  env.PGUSER = decodeURIComponent(url.username);
  env.PGPASSWORD = decodeURIComponent(url.password);
  env.PGDATABASE = database;
  const sslmode = url.searchParams.get('sslmode');
  if (sslmode) env.PGSSLMODE = sslmode;
  else delete env.PGSSLMODE;
  return { env, database };
}

export function pgDumpArgs(database: string, file: string): string[] {
  return ['--format=custom', '--no-owner', '--no-acl', '--file', file, database];
}

export function pgRestoreArgs(database: string, file: string): string[] {
  return ['--no-owner', '--no-acl', '--exit-on-error', '--single-transaction', '--dbname', database, file];
}
