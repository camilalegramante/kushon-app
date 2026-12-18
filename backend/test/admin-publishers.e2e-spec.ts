import { PublisherRepository } from '../src/infra/repositories/publisher.repository';
import { TestApp } from './support/test-app';

describe('Admin: publishers (e2e)', () => {
  let app: TestApp;
  let api: ReturnType<TestApp['api']>;

  beforeAll(async () => {
    app = await TestApp.start();
  });
  beforeEach(async () => {
    await app.reset();
    api = app.api(await app.fixtures.admin());
  });
  afterAll(() => app?.stop());

  const create = (body: object) => api.post('/api/publishers').send(body);

  it('creates a publisher that then appears in the public list', async () => {
    const { body } = await create({ name: 'Panini', country: 'Brasil' }).expect(
      201,
    );
    expect(body).toMatchObject({
      success: true,
      message: 'Editora criada com sucesso',
      data: { name: 'Panini', country: 'Brasil' },
    });

    await create({ name: 'JBC' }).expect(201);
    const list = await app.api().get('/api/publishers').expect(200);
    expect(list.body.success).toBe(true);
    expect(list.body.data.map((p) => p.name)).toEqual(['JBC', 'Panini']);
  });

  it.each([
    ['no name', {}, 'Informe o nome da editora'],
    ['an empty name', { name: '' }, 'Informe o nome da editora'],
    ['a name that is not text', { name: 1 }, 'Informe o nome da editora'],
    [
      'a country that is not text',
      { name: 'Panini', country: 1 },
      'O país deve ser um texto',
    ],
    [
      'unknown fields',
      { name: 'Panini', id: 'chosen-by-client' },
      'Campo não permitido: id',
    ],
  ])('rejects %s', async (_, data, message) => {
    const { body } = await create(data).expect(400);
    expect(body.message).toEqual([message]);
    expect(await app.db.prisma.publisher.count()).toBe(0);
  });

  it('explains that the name is taken', async () => {
    const { name } = await app.fixtures.publisher();

    const { body } = await create({ name });

    expect(body).toEqual({
      success: false,
      message: 'Já existe uma editora com este nome',
    });
    expect(await app.db.prisma.publisher.count()).toBe(1);
  });

  it('does not disguise unexpected failures as a taken name', async () => {
    jest
      .spyOn(app.get(PublisherRepository), 'create')
      .mockRejectedValueOnce(new Error('secret detail'));

    const { body } = await create({ name: 'Panini' }).expect(500);
    expect(JSON.stringify(body)).not.toContain('secret detail');
  });
});
