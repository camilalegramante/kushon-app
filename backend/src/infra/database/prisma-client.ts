import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { existsSync } from 'fs';
import { join } from 'path';
import { getAppMode } from '../../config/app-mode';
import { postgresOptions } from './postgres-options';

/** A PrismaClient that already knows which database to connect to. */
export type PrismaClientClass = new () => PrismaClient;

/**
 * Returns the client class for the current MODE. Both clients are generated from the
 * same models, so the PostgreSQL client's types describe either one.
 */
export function getPrismaClientClass(): PrismaClientClass {
  return getAppMode() === 'prod' ? postgresClient() : sqliteClient();
}

function postgresClient(): PrismaClientClass {
  return class extends PrismaClient {
    constructor() {
      const databaseUrl = process.env.DATABASE_URL;
      if (!databaseUrl) {
        throw new Error('DATABASE_URL is required when MODE=prod');
      }
      const schema = new URL(databaseUrl).searchParams.get('schema');
      super({
        adapter: new PrismaPg(
          postgresOptions(databaseUrl),
          schema ? { schema } : undefined,
        ),
      });
    }
  };
}

/* eslint-disable @typescript-eslint/no-require-imports -- only loaded, and only installed, for local development */
function sqliteClient(): PrismaClientClass {
  const clientPath = join(process.cwd(), 'generated', 'prisma-sqlite');
  if (!existsSync(clientPath)) {
    throw new Error(
      'MODE=dev needs the local SQLite database. Run `npm run db:local` in backend/ first.',
    );
  }
  const { PrismaClient: SqliteClient } = require(clientPath) as {
    PrismaClient: typeof PrismaClient;
  };
  const { PrismaBetterSqlite3 } =
    require('@prisma/adapter-better-sqlite3') as typeof import('@prisma/adapter-better-sqlite3');

  return class extends SqliteClient {
    constructor() {
      // Set by the test setup so tests never open kushon.db.
      const url =
        process.env.SQLITE_URL ??
        `file:${join(process.cwd(), '..', 'kushon.db')}`;
      super({
        // The date format Prisma 6 used, so existing databases stay readable.
        adapter: new PrismaBetterSqlite3(
          { url },
          { timestampFormat: 'unixepoch-ms' },
        ),
      });
    }
  };
}
/* eslint-enable @typescript-eslint/no-require-imports */
