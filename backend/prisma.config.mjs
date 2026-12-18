import { existsSync } from 'fs';
import { defineConfig } from 'prisma/config';

// Prisma CLI settings for PostgreSQL. prisma.sqlite.config.mjs has the local ones.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'ts-node prisma/seed.ts' },
  // Empty is fine for commands that do not connect, such as generate.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
