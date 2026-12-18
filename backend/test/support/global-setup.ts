import { execFileSync } from 'child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { BACKEND_DIR, TEMPLATE_DB } from './paths';

const SQLITE_SCHEMA = join(BACKEND_DIR, 'prisma', 'schema.sqlite.prisma');
const SQLITE_CONFIG = ['--config', 'prisma.sqlite.config.mjs'];
const GENERATED_DIR = join(BACKEND_DIR, 'generated');
const CLIENT_SCHEMA = join(GENERATED_DIR, 'prisma-sqlite', 'schema.prisma');

const node = (...args: string[]) =>
  execFileSync(process.execPath, args, {
    cwd: BACKEND_DIR,
    env: { ...process.env, SQLITE_URL: `file:${TEMPLATE_DB}` },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const prisma = (...args: string[]) =>
  node(require.resolve('prisma/build/index.js'), ...args);

/** Builds the template database from schema.prisma, unless it is already up to date. */
export default function globalSetup(): void {
  node(join(BACKEND_DIR, 'scripts', 'sync-sqlite-schema.js'));

  // Generating is slow, so only do it when the models changed since last time.
  const stampFile = join(GENERATED_DIR, 'test-client.stamp');
  const schema = readFileSync(SQLITE_SCHEMA, 'utf8');
  const isCurrent =
    existsSync(CLIENT_SCHEMA) &&
    existsSync(stampFile) &&
    readFileSync(stampFile, 'utf8') === schema;
  if (!isCurrent) {
    prisma('generate', ...SQLITE_CONFIG);
    prisma('generate');
    writeFileSync(stampFile, schema);
  }

  // Same for the database. Mutation testing runs this hundreds of times.
  const templateStamp = `${TEMPLATE_DB}.schema`;
  if (
    existsSync(TEMPLATE_DB) &&
    existsSync(templateStamp) &&
    readFileSync(templateStamp, 'utf8') === schema
  ) {
    return;
  }
  rmSync(templateStamp, { force: true });
  rmSync(TEMPLATE_DB, { force: true });
  prisma('db', 'push', ...SQLITE_CONFIG);
  writeFileSync(templateStamp, schema);
}
