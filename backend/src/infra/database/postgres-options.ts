import type { PoolConfig } from 'pg';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const STRICT_SSL_MODES = ['verify-ca', 'verify-full'];

/**
 * Connection options for the `pg` driver that keep how Prisma 6 connected: encrypted, but
 * accepting the self-signed certificates used by Heroku Postgres, which `pg` refuses.
 * `?sslmode=verify-full` checks the certificate and `?sslmode=disable` turns SSL off.
 */
export function postgresOptions(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  const sslMode = url.searchParams.get('sslmode');
  // The driver waits forever by default; Prisma 6 gave up after 5 seconds.
  const connectionTimeoutMillis = 5000;

  if (STRICT_SSL_MODES.includes(sslMode)) {
    return { connectionString: databaseUrl, connectionTimeoutMillis };
  }

  // An sslmode in the URL would override the ssl option.
  url.searchParams.delete('sslmode');
  const withoutSsl =
    sslMode === 'disable' || (!sslMode && LOCAL_HOSTS.includes(url.hostname));
  return {
    connectionString: url.toString(),
    connectionTimeoutMillis,
    ssl: withoutSsl ? false : { rejectUnauthorized: false },
  };
}
