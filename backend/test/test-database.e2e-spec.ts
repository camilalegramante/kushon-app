import { Fixtures } from './support/fixtures';
import { TestDatabase } from './support/test-database';

describe('TestDatabase', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await TestDatabase.create();
  });
  afterAll(() => db?.close());

  it('empties every table on reset and stays usable', async () => {
    const fixtures = new Fixtures(db.prisma);
    const user = await fixtures.user();
    const title = await fixtures.title({ volumes: 1 });
    await fixtures.ownedVolume(user.id, title.volumes[0].id);
    await fixtures.emailPreference(user.id, title.id);

    await db.reset();

    expect(await db.prisma.user.count()).toBe(0);
    expect(await db.prisma.title.count()).toBe(0);
    await expect(fixtures.title({ volumes: 1 })).resolves.toBeDefined();
  });
});
