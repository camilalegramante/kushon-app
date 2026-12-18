import { copyFileSync, rmSync } from 'fs';
import type { PrismaService } from '../../src/infra/database/prisma.service';
import { TEMPLATE_DB, TEST_DB } from './paths';

/**
 * Local SQLite database for tests, separate from the development kushon.db.
 *
 *   beforeAll(async () => { db = await TestDatabase.create(); });
 *   beforeEach(() => db.reset());
 *   afterAll(() => db.close());
 *
 * API tests should use TestApp, which manages one of these.
 */
export class TestDatabase {
  private constructor(readonly prisma: PrismaService) {}

  /** Replaces this worker's database with a freshly migrated, empty one. */
  static async create(): Promise<TestDatabase> {
    TestDatabase.deleteFiles();
    copyFileSync(TEMPLATE_DB, TEST_DB);

    // Loaded here for the same reason as in test-app.ts.
    const prismaService =
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('../../src/infra/database/prisma.service') as typeof import('../../src/infra/database/prisma.service');
    const prisma = new prismaService.PrismaService();
    await prisma.$connect();

    // Last line of defence before reset() starts deleting rows.
    const [{ file }] = await prisma.$queryRaw<
      { file: string }[]
    >`SELECT file FROM pragma_database_list WHERE name = 'main'`;
    if (!/kushon\.test-\w+\.db$/.test(file)) {
      await prisma.$disconnect();
      throw new Error(`Refusing to run tests against "${file}"`);
    }
    return new TestDatabase(prisma);
  }

  /** Deletes every row and keeps the schema. */
  async reset(): Promise<void> {
    // Children before parents: some relations are onDelete: Restrict.
    await this.prisma.$transaction([
      this.prisma.notificationPreference.deleteMany(),
      this.prisma.userVolume.deleteMany(),
      this.prisma.userRole.deleteMany(),
      this.prisma.volume.deleteMany(),
      this.prisma.title.deleteMany(),
      this.prisma.publisher.deleteMany(),
      this.prisma.user.deleteMany(),
    ]);
    await this.assertEmpty();
  }

  async close(): Promise<void> {
    await this.prisma.$disconnect();
    TestDatabase.deleteFiles();
  }

  /** Fails loudly when a new model was not added to reset(). */
  private async assertEmpty(): Promise<void> {
    const tables = await this.prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`;
    for (const { name } of tables) {
      const rows = await this.prisma.$queryRawUnsafe<unknown[]>(
        `SELECT 1 FROM "${name}" LIMIT 1`,
      );
      if (rows.length > 0) {
        throw new Error(
          `Table "${name}" still has rows: add its model to TestDatabase.reset()`,
        );
      }
    }
  }

  private static deleteFiles(): void {
    for (const suffix of ['', '-journal', '-wal', '-shm']) {
      rmSync(TEST_DB + suffix, { force: true });
    }
  }
}
