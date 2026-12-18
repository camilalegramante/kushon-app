import { PrismaPg } from '@prisma/adapter-pg';
import { tmpdir } from 'os';
import { postgresOptions } from './postgres-options';
import { getPrismaClientClass } from './prisma-client';

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: jest.fn(() => ({ provider: 'postgres', adapterName: 'fake' })),
}));
const sqliteAdapter = jest.fn((..._args: unknown[]) => ({
  provider: 'sqlite',
  adapterName: 'fake',
}));
jest.mock('@prisma/adapter-better-sqlite3', () => ({
  PrismaBetterSqlite3: function (...args: unknown[]) {
    return sqliteAdapter(...args);
  },
}));

describe('getPrismaClientClass', () => {
  const originalEnv = { ...process.env };
  const originalDir = process.cwd();
  afterEach(() => {
    process.env = { ...originalEnv };
    process.chdir(originalDir);
    jest.clearAllMocks();
  });

  describe('MODE=prod', () => {
    const url = 'postgres://u:p@db.example.com/app';
    beforeEach(() => {
      process.env.MODE = 'prod';
    });

    it('connects to DATABASE_URL', () => {
      process.env.DATABASE_URL = url;
      new (getPrismaClientClass())();
      expect(PrismaPg).toHaveBeenCalledWith(postgresOptions(url), undefined);
      expect(sqliteAdapter).not.toHaveBeenCalled();
    });

    it('uses the schema named in the URL', () => {
      process.env.DATABASE_URL = `${url}?schema=other`;
      new (getPrismaClientClass())();
      expect(PrismaPg).toHaveBeenCalledWith(expect.anything(), {
        schema: 'other',
      });
    });

    it('requires DATABASE_URL', () => {
      delete process.env.DATABASE_URL;
      const Client = getPrismaClientClass();
      expect(() => new Client()).toThrow(
        'DATABASE_URL is required when MODE=prod',
      );
    });
  });

  describe('MODE=dev', () => {
    beforeEach(() => {
      process.env.MODE = 'dev';
      process.env.DATABASE_URL = 'postgres://must-not-be-used/db';
    });
    const dates = { timestampFormat: 'unixepoch-ms' };

    it('uses kushon.db at the repository root', () => {
      delete process.env.SQLITE_URL;
      new (getPrismaClientClass())();
      const root = originalDir.replace(/\/[^/]+$/, '');
      expect(sqliteAdapter).toHaveBeenCalledWith(
        { url: `file:${root}/kushon.db` },
        dates,
      );
      expect(PrismaPg).not.toHaveBeenCalled();
    });

    it('uses SQLITE_URL when set', () => {
      process.env.SQLITE_URL = 'file:/tmp/other.db';
      new (getPrismaClientClass())();
      expect(sqliteAdapter).toHaveBeenCalledWith(
        { url: 'file:/tmp/other.db' },
        dates,
      );
    });

    it('says how to create the database when it is missing', () => {
      process.chdir(tmpdir());
      expect(() => getPrismaClientClass()).toThrow('npm run db:local');
    });
  });
});
