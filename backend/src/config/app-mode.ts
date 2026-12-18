import { existsSync } from 'fs';

export type AppMode = 'dev' | 'prod';

// MODE is needed while modules are still being imported, before ConfigModule
// loads .env. Variables already set in the environment take precedence.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

/**
 * MODE=dev uses the local SQLite file; MODE=prod uses DATABASE_URL (PostgreSQL).
 * Defaults to prod so a deployment without MODE never falls back to SQLite.
 */
export function getAppMode(): AppMode {
  const mode = process.env.MODE || 'prod';
  if (mode !== 'dev' && mode !== 'prod') {
    throw new Error(`Invalid MODE "${mode}": expected "dev" or "prod"`);
  }
  return mode;
}
