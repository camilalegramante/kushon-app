import { TestApp } from './support/test-app';

describe('Titles (e2e)', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await TestApp.start();
  });
  beforeEach(() => app.reset());
  afterAll(() => app?.stop());

  it('lists titles, newest first', async () => {
    const newer = new Date('2025-02-01');
    const older = new Date('2025-01-01');
    await app.fixtures.title({ name: 'Middle', createdAt: newer });
    await app.fixtures.title({ name: 'Oldest', createdAt: older });
    await app.fixtures.title({ name: 'Newest' });

    const { body } = await app.api().get('/api/titles').expect(200);

    expect(body.success).toBe(true);
    expect(body.data.map((t) => t.name)).toEqual([
      'Newest',
      'Middle',
      'Oldest',
    ]);
  });

  it("lists only that title's volumes, by number", async () => {
    const title = await app.fixtures.title();
    await app.fixtures.title({ volumes: 2 });
    for (const number of [3, 1, 2]) {
      await app.db.prisma.volume.create({
        data: { number, titleId: title.id },
      });
    }

    const { body } = await app
      .api()
      .get(`/api/titles/${title.id}/volumes`)
      .expect(200);

    expect(body.success).toBe(true);
    expect(body.data.map((v) => [v.titleId, v.number])).toEqual([
      [title.id, 1],
      [title.id, 2],
      [title.id, 3],
    ]);
  });

  it('returns one title, or an error when it does not exist', async () => {
    const title = await app.fixtures.title({ name: 'Akira' });

    const found = await app.api().get(`/api/titles/${title.id}`).expect(200);
    expect(found.body).toMatchObject({
      success: true,
      data: { name: 'Akira' },
    });

    const missing = await app.api().get('/api/titles/missing');
    expect(missing.body).toEqual({
      success: false,
      message: 'Título não encontrado',
    });
  });
});
