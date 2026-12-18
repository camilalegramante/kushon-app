import { Logger } from '@nestjs/common';
import { join } from 'path';
import { NotificationService } from '../src/application/services/notification.service';
import {
  getUploadsDir,
  MAX_COVER_BYTES,
} from '../src/infra/config/multer.config';
import { TitleRepository } from '../src/infra/repositories/title.repository';
import { TestApp } from './support/test-app';

const IMAGE = Buffer.from('image bytes');
const png = (filename = 'cover.png') => ({
  filename,
  contentType: 'image/png',
});

describe('Admin: titles (e2e)', () => {
  let app: TestApp;
  let api: ReturnType<TestApp['api']>;

  beforeAll(async () => {
    app = await TestApp.start();
  });
  beforeEach(async () => {
    await app.reset();
    api = app.api(await app.fixtures.admin());
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app?.stop());

  const findTitle = (id: string) =>
    app.db.prisma.title.findUnique({
      where: { id },
      include: { volumes: { orderBy: { number: 'asc' } } },
    });

  /** Multipart request, as the admin forms send it. */
  const postForm = (data: unknown) =>
    api.post('/api/titles').field('data', JSON.stringify(data));
  const putForm = (id: string, data: unknown) =>
    api.put(`/api/titles/${id}`).field('data', JSON.stringify(data));

  describe('POST /api/titles', () => {
    let valid: {
      name: string;
      publisherId: string;
      volumes: { number: number; title?: string }[];
    };

    beforeEach(async () => {
      const publisher = await app.fixtures.publisher();
      valid = {
        name: 'Slam Dunk',
        publisherId: publisher.id,
        volumes: [{ number: 1, title: 'Vol. 1' }, { number: 2 }],
      };
    });

    it('saves every field, the volumes and their covers', async () => {
      const { body } = await postForm({
        ...valid,
        synopsis: 'Basquete',
        author: 'Takehiko Inoue',
        genre: 'Esporte',
      })
        .attach('mainCover', IMAGE, png())
        .attach('volume_2', IMAGE, png())
        .expect(201);

      expect(body).toMatchObject({
        success: true,
        message: 'Título criado com sucesso',
        data: { name: 'Slam Dunk', slug: 'slam-dunk' },
      });

      const title = await findTitle(body.data.id);
      expect(title).toMatchObject({
        name: 'Slam Dunk',
        slug: 'slam-dunk',
        synopsis: 'Basquete',
        author: 'Takehiko Inoue',
        genre: 'Esporte',
        status: 'ONGOING',
        publisherId: valid.publisherId,
        coverImage: expect.stringMatching(/^\/uploads\/mainCover-.+\.png$/),
        volumes: [
          { number: 1, title: 'Vol. 1', coverImage: null },
          {
            number: 2,
            title: null,
            coverImage: expect.stringMatching(/^\/uploads\/volume_2-.+\.png$/),
          },
        ],
      });
      expect(app.uploads().sort()).toEqual(
        [title.coverImage, title.volumes[1].coverImage].map((path) =>
          path.replace('/uploads/', ''),
        ),
      );
    });

    it('accepts plain JSON without files', async () => {
      const { body } = await api
        .post('/api/titles')
        .send({ ...valid, coverImage: '/uploads/existing.png' })
        .expect(201);

      const title = await findTitle(body.data.id);
      expect(title.coverImage).toBe('/uploads/existing.png');
      expect(title.volumes).toHaveLength(2);
    });

    it.each([
      ['no name', { name: undefined }, 'Informe o nome do título'],
      ['an empty name', { name: '' }, 'Informe o nome do título'],
      ['a name that is not text', { name: 1 }, 'Informe o nome do título'],
      ['no publisher', { publisherId: undefined }, 'Informe a editora'],
      [
        'no volumes list',
        { volumes: undefined },
        'A lista de volumes é inválida',
      ],
      [
        'volumes that are not a list',
        { volumes: 'two' },
        'A lista de volumes é inválida',
      ],
      ['an empty volume', { volumes: [null] }, 'A lista de volumes é inválida'],
      [
        'volume number zero',
        { volumes: [{ number: 0 }] },
        'O número de cada volume deve ser um inteiro maior que zero',
      ],
      [
        'a fractional volume number',
        { volumes: [{ number: 1.5 }] },
        'O número de cada volume deve ser um inteiro maior que zero',
      ],
      [
        'a volume number as text',
        { volumes: [{ number: '1' }] },
        'O número de cada volume deve ser um inteiro maior que zero',
      ],
      [
        'repeated volume numbers',
        { volumes: [{ number: 1 }, { number: 1 }] },
        'Há volumes com o mesmo número',
      ],
      [
        'unknown volume fields',
        { volumes: [{ number: 1, id: 'x' }] },
        'Campo não permitido: id',
      ],
      [
        'a volume title that is not text',
        { volumes: [{ number: 1, title: 1 }] },
        'O título de cada volume deve ser um texto',
      ],
      [
        'a volume cover that is not text',
        { volumes: [{ number: 1, coverImage: 1 }] },
        'O endereço da capa deve ser um texto',
      ],
      [
        'a synopsis that is not text',
        { synopsis: 1 },
        'A sinopse deve ser um texto',
      ],
      [
        'an author that is not text',
        { author: 1 },
        'O autor deve ser um texto',
      ],
      ['a genre that is not text', { genre: 1 }, 'O gênero deve ser um texto'],
      [
        'a cover that is not text',
        { coverImage: 1 },
        'O endereço da capa deve ser um texto',
      ],
      ['unknown fields', { id: 'chosen-by-client' }, 'Campo não permitido: id'],
    ])('rejects %s and discards the upload', async (_, change, message) => {
      const { body } = await postForm({ ...valid, ...change })
        .attach('mainCover', IMAGE, png())
        .expect(400);

      expect(body.message).toEqual([message]);
      expect(await app.db.prisma.title.count()).toBe(0);
      expect(app.uploads()).toEqual([]);
    });

    it.each(['', '{broken', 'null', '[]', '"text"'])(
      'rejects data that is not a JSON object: %j',
      async (data) => {
        const { body } = await api
          .post('/api/titles')
          .field('data', data)
          .expect(400);
        expect(body.message).toBe('Dados inválidos');
      },
    );

    it('rejects a request without a body', async () => {
      await api.post('/api/titles').expect(400);
    });

    it('explains that the publisher does not exist', async () => {
      const { body } = await postForm({
        ...valid,
        publisherId: 'missing',
      }).attach('mainCover', IMAGE, png());

      expect(body).toEqual({
        success: false,
        message: 'Erro ao criar título: editora não encontrada',
      });
      expect(app.uploads()).toEqual([]);
    });

    it('allows a repeated name only in another publisher', async () => {
      await postForm(valid).expect(201);

      const repeated = await postForm(valid).attach('mainCover', IMAGE, png());
      expect(repeated.body).toEqual({
        success: false,
        message:
          'Erro ao criar título: já existe um título com nome igual ou equivalente nesta editora',
      });
      expect(app.uploads()).toEqual([]);

      const { id } = await app.fixtures.publisher();
      const elsewhere = await postForm({ ...valid, publisherId: id });
      expect(elsewhere.body.success).toBe(true);
      expect(await app.db.prisma.title.count()).toBe(2);
    });

    it('logs unexpected failures without exposing them', async () => {
      jest
        .spyOn(app.get(TitleRepository), 'create')
        .mockRejectedValueOnce(new Error('secret detail'));
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();

      const { body } = await postForm(valid);

      expect(body).toEqual({ success: false, message: 'Erro ao criar título' });
      expect(log).toHaveBeenCalledWith(
        'Erro ao criar título',
        expect.stringContaining('secret detail'),
      );
    });
  });

  describe('cover uploads', () => {
    let titleId: string;

    beforeEach(async () => {
      titleId = (await app.fixtures.title({ volumes: 1 })).id;
    });

    const upload = (
      field: string,
      content: Buffer,
      options: { filename: string; contentType: string },
    ) => putForm(titleId, { author: 'New' }).attach(field, content, options);

    it.each([
      ['image/jpeg', '.jpg'],
      ['image/png', '.png'],
      ['image/gif', '.gif'],
      ['image/webp', '.webp'],
    ])(
      'saves %s as %s, whatever the file is called',
      async (contentType, ext) => {
        const { body } = await upload('mainCover', IMAGE, {
          filename: 'page.html',
          contentType,
        });

        expect(body.success).toBe(true);
        expect(app.uploads()).toEqual([
          expect.stringMatching(new RegExp(`^mainCover-[\\w-]+\\${ext}$`)),
        ]);
      },
    );

    it.each(['text/html', 'image/svg+xml', 'application/pdf'])(
      'rejects %s',
      async (contentType) => {
        const { body } = await upload('mainCover', IMAGE, {
          filename: 'cover.png',
          contentType,
        }).expect(400);
        expect(body.message).toBe(
          'Apenas imagens JPG, PNG, GIF ou WebP são permitidas',
        );
        expect(app.uploads()).toEqual([]);
      },
    );

    it.each([
      'other',
      'volume_',
      'volume_0',
      'volume_1x',
      'xmainCover',
      'volume_a',
    ])('rejects a file in the field "%s"', async (field) => {
      const { body } = await upload(field, IMAGE, png()).expect(400);
      expect(body.message).toBe('Campo de arquivo inválido');
      expect(app.uploads()).toEqual([]);
    });

    it('accepts covers up to 5 MB only', async () => {
      expect(MAX_COVER_BYTES).toBe(5 * 1024 * 1024);

      await upload(
        'mainCover',
        Buffer.alloc(MAX_COVER_BYTES + 1),
        png(),
      ).expect(413);
      expect(app.uploads()).toEqual([]);
      expect((await findTitle(titleId)).author).toBeNull();

      await upload('mainCover', Buffer.alloc(MAX_COVER_BYTES), png()).expect(
        200,
      );
      expect(app.uploads()).toHaveLength(1);
    });

    it('uses backend/uploads unless UPLOADS_DIR is set', () => {
      const testDir = process.env.UPLOADS_DIR;
      expect(getUploadsDir()).toBe(testDir);
      delete process.env.UPLOADS_DIR;
      try {
        expect(getUploadsDir()).toBe(join(process.cwd(), 'uploads'));
      } finally {
        process.env.UPLOADS_DIR = testDir;
      }
    });

    it('accepts the 201 covers the admin form allows, and no more', async () => {
      const send = (count: number) => {
        const request = putForm(titleId, { author: 'New' });
        for (let n = 1; n <= count; n++) {
          request.attach(`volume_${n}`, IMAGE, png());
        }
        return request;
      };
      await send(201).expect(200);
      await send(202).expect(400);
    });

    it.each(['anonymous', 'user'])('saves nothing sent by %s', async (who) => {
      const client =
        who === 'user' ? app.api(await app.fixtures.user()) : app.api();
      const { body } = await client
        .put(`/api/titles/${titleId}`)
        .field('data', JSON.stringify({ author: 'New' }))
        .attach('mainCover', IMAGE, png());

      expect(body.statusCode).toBe(who === 'user' ? 403 : 401);
      expect(app.uploads()).toEqual([]);
      expect((await findTitle(titleId)).author).toBeNull();
    });
  });

  describe('PUT /api/titles/:id', () => {
    it('updates every field', async () => {
      const title = await app.fixtures.title();
      const publisher = await app.fixtures.publisher();
      const changes = {
        name: 'Vinland Saga',
        synopsis: 'Vikings',
        author: 'Makoto Yukimura',
        genre: 'Histórico',
        status: 'HIATUS',
        coverImage: '/uploads/other.png',
        publisherId: publisher.id,
      };

      const { body } = await api
        .put(`/api/titles/${title.id}`)
        .send(changes)
        .expect(200);

      expect(body).toMatchObject({
        success: true,
        message: 'Título atualizado com sucesso',
        data: { id: title.id, ...changes },
      });
      expect(await findTitle(title.id)).toMatchObject({
        ...changes,
        slug: 'vinland-saga',
      });
    });

    it('keeps the fields that were not sent', async () => {
      const before = await app.fixtures.title({
        synopsis: 'S',
        author: 'A',
        genre: 'G',
        status: 'COMPLETED',
        coverImage: '/uploads/c.png',
        volumes: 1,
      });

      await api
        .put(`/api/titles/${before.id}`)
        .send({ author: 'B' })
        .expect(200);
      expect(await findTitle(before.id)).toEqual({
        ...before,
        author: 'B',
        updatedAt: expect.any(Date),
      });

      await api
        .put(`/api/titles/${before.id}`)
        .send({ genre: 'H' })
        .expect(200);
      expect(await findTitle(before.id)).toMatchObject({
        author: 'B',
        genre: 'H',
      });
    });

    it('replaces only the covers that were sent', async () => {
      const title = await app.fixtures.title({
        volumes: 2,
        coverImage: '/uploads/old.png',
      });

      await putForm(title.id, { author: 'A' })
        .attach('volume_2', IMAGE, png())
        .expect(200);
      let saved = await findTitle(title.id);
      expect(saved.coverImage).toBe('/uploads/old.png');
      expect(saved.volumes[0].coverImage).toBeNull();
      expect(saved.volumes[1].coverImage).toMatch(/^\/uploads\/volume_2-/);

      // Covers alone are a valid update.
      const { body } = await api
        .put(`/api/titles/${title.id}`)
        .attach('mainCover', IMAGE, png());
      expect(body.success).toBe(true);
      expect(body.data.coverImage).toMatch(/^\/uploads\/mainCover-/);
      saved = await findTitle(title.id);
      expect(saved.coverImage).toBe(body.data.coverImage);
      expect(saved.volumes[1].coverImage).toMatch(/^\/uploads\/volume_2-/);
    });

    it('adds new volumes with covers and leaves existing ones alone', async () => {
      const title = await app.fixtures.title({ volumes: 1 });

      await putForm(title.id, {
        volumes: [
          { number: 1, title: 'Renamed' },
          { number: 2, title: 'Vol. 2' },
        ],
      })
        .attach('volume_2', IMAGE, png())
        .expect(200);

      expect((await findTitle(title.id)).volumes).toMatchObject([
        { number: 1, title: 'Volume 1' },
        {
          number: 2,
          title: 'Vol. 2',
          coverImage: expect.stringMatching(/^\/uploads\/volume_2-/),
        },
      ]);
    });

    it('ignores a cover for a volume the title does not have', async () => {
      const title = await app.fixtures.title({ volumes: 1 });

      const { body } = await putForm(title.id, { author: 'A' }).attach(
        'volume_9',
        IMAGE,
        png(),
      );

      expect(body.success).toBe(true);
      expect((await findTitle(title.id)).volumes).toEqual(title.volumes);
    });

    it("does not touch another title's volumes", async () => {
      const other = await app.fixtures.title({ volumes: 1 });
      const title = await app.fixtures.title();

      await putForm(title.id, { volumes: [{ number: 1 }] })
        .attach('volume_1', IMAGE, png())
        .expect(200);

      expect((await findTitle(title.id)).volumes).toHaveLength(1);
      expect((await findTitle(other.id)).volumes).toEqual(other.volumes);
    });

    it.each([
      ['an empty name', { name: '' }, 'Informe o nome do título'],
      ['a name that is not text', { name: 1 }, 'Informe o nome do título'],
      [
        'a synopsis that is not text',
        { synopsis: 1 },
        'A sinopse deve ser um texto',
      ],
      [
        'an author that is not text',
        { author: 1 },
        'O autor deve ser um texto',
      ],
      ['a genre that is not text', { genre: 1 }, 'O gênero deve ser um texto'],
      [
        'a cover that is not text',
        { coverImage: 1 },
        'O endereço da capa deve ser um texto',
      ],
      ['a publisher that is not text', { publisherId: 1 }, 'Informe a editora'],
      ['an unknown status', { status: 'CANCELLED' }, 'Status inválido'],
      [
        'volumes that are not a list',
        { volumes: 'two' },
        'A lista de volumes é inválida',
      ],
      ['an empty volume', { volumes: [null] }, 'A lista de volumes é inválida'],
      [
        'a volume without number',
        { volumes: [{ title: 'x' }] },
        'O número de cada volume deve ser um inteiro maior que zero',
      ],
      [
        'volume number zero',
        { volumes: [{ number: 0 }] },
        'O número de cada volume deve ser um inteiro maior que zero',
      ],
      [
        'a fractional volume number',
        { volumes: [{ number: 1.5 }] },
        'O número de cada volume deve ser um inteiro maior que zero',
      ],
      [
        'a volume title that is not text',
        { volumes: [{ number: 5, title: 1 }] },
        'O título de cada volume deve ser um texto',
      ],
      [
        'repeated volume numbers',
        { volumes: [{ number: 5 }, { number: 5 }] },
        'Há volumes com o mesmo número',
      ],
      [
        'unknown volume fields',
        { volumes: [{ number: 5, id: 'x' }] },
        'Campo não permitido: id',
      ],
      [
        'unknown fields',
        { createdAt: '2020-01-01' },
        'Campo não permitido: createdAt',
      ],
    ])('rejects %s without changing anything', async (_, change, message) => {
      const before = await app.fixtures.title({ volumes: 1 });

      const json = await api
        .put(`/api/titles/${before.id}`)
        .send(change)
        .expect(400);
      expect(json.body.message).toEqual([message]);
      await putForm(before.id, change)
        .attach('mainCover', IMAGE, png())
        .expect(400);

      expect(await findTitle(before.id)).toEqual(before);
      expect(app.uploads()).toEqual([]);
    });

    it('asks for data when nothing was sent', async () => {
      const { id } = await app.fixtures.title();
      const { body } = await api.put(`/api/titles/${id}`).send({});
      expect(body).toEqual({
        success: false,
        message: 'Nenhum dado fornecido para atualização',
      });
    });

    it('reports a missing title and discards the upload', async () => {
      const { body } = await putForm('missing', {
        volumes: [{ number: 1 }],
      }).attach('mainCover', IMAGE, png());

      expect(body).toEqual({
        success: false,
        message: 'Título não encontrado',
      });
      expect(app.uploads()).toEqual([]);
    });

    it('explains conflicts with other titles and missing publishers', async () => {
      const other = await app.fixtures.title();
      const title = await app.fixtures.title({
        publisherId: other.publisherId,
      });
      const update = async (change: object) =>
        (await api.put(`/api/titles/${title.id}`).send(change)).body;

      expect(await update({ name: other.name })).toEqual({
        success: false,
        message:
          'Erro ao atualizar título: já existe um título com nome igual ou equivalente nesta editora',
      });
      expect(await update({ publisherId: 'missing' })).toEqual({
        success: false,
        message: 'Erro ao atualizar título: editora não encontrada',
      });
      expect(await findTitle(title.id)).toEqual(title);
    });

    it('emails only subscribers of that title, and only about new volumes', async () => {
      const [subscriber, optedOut, elsewhere] = [
        await app.fixtures.user(),
        await app.fixtures.user(),
        await app.fixtures.user(),
      ];
      const title = await app.fixtures.title({ volumes: 1 });
      const otherTitle = await app.fixtures.title();
      await app.fixtures.emailPreference(subscriber.id, title.id);
      await app.fixtures.emailPreference(optedOut.id, title.id, false);
      await app.fixtures.emailPreference(elsewhere.id, otherTitle.id);

      await api
        .put(`/api/titles/${title.id}`)
        .send({ volumes: [{ number: 1 }, { number: 2 }] })
        .expect(200);

      expect(app.sendEmail.mock.calls).toEqual([
        [subscriber.email, subscriber.name, title.name, 2],
      ]);
    });

    it('keeps the volume and emails the others when one email fails', async () => {
      const title = await app.fixtures.title();
      for (let i = 0; i < 2; i++) {
        const user = await app.fixtures.user();
        await app.fixtures.emailPreference(user.id, title.id);
      }
      app.sendEmail.mockRejectedValueOnce(new Error('SMTP down'));
      jest.spyOn(console, 'error').mockImplementation();

      const { body } = await api
        .put(`/api/titles/${title.id}`)
        .send({ volumes: [{ number: 1 }] });

      expect(body.success).toBe(true);
      expect(app.sendEmail).toHaveBeenCalledTimes(2);
      expect((await findTitle(title.id)).volumes).toHaveLength(1);
    });

    it('keeps the volume when subscribers cannot be loaded', async () => {
      const title = await app.fixtures.title();
      jest
        .spyOn(app.get(NotificationService), 'notifyUsersOnNewVolume')
        .mockRejectedValueOnce(new Error('database busy'));
      jest.spyOn(console, 'error').mockImplementation();

      const { body } = await api
        .put(`/api/titles/${title.id}`)
        .send({ volumes: [{ number: 1 }] });

      expect(body.success).toBe(true);
      expect((await findTitle(title.id)).volumes).toHaveLength(1);
    });
  });

  describe('DELETE /api/titles/:id', () => {
    it('deletes only that title, with its volumes and preferences', async () => {
      const user = await app.fixtures.user();
      const title = await app.fixtures.title({ volumes: 2 });
      const other = await app.fixtures.title({ volumes: 1 });
      await app.fixtures.emailPreference(user.id, title.id);

      const { body } = await api.delete(`/api/titles/${title.id}`).expect(200);

      expect(body).toEqual({
        success: true,
        message: 'Título excluído com sucesso',
      });
      expect(await findTitle(title.id)).toBeNull();
      expect(await findTitle(other.id)).toEqual(other);
      expect(await app.db.prisma.volume.count()).toBe(1);
      expect(await app.db.prisma.notificationPreference.count()).toBe(0);
    });

    it('reports a missing title', async () => {
      const { body } = await api.delete('/api/titles/missing');
      expect(body).toEqual({
        success: false,
        message: 'Título não encontrado',
      });
    });

    it('is not blocked by progress on another title', async () => {
      const user = await app.fixtures.user();
      const title = await app.fixtures.title({ volumes: 1 });
      const other = await app.fixtures.title({ volumes: 1 });
      await app.fixtures.ownedVolume(user.id, other.volumes[0].id);

      const { body } = await api.delete(`/api/titles/${title.id}`);
      expect(body.success).toBe(true);
    });

    it('logs unexpected failures without exposing them', async () => {
      jest
        .spyOn(app.get(TitleRepository), 'delete')
        .mockRejectedValueOnce(new Error('secret detail'));
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const { id } = await app.fixtures.title();

      const { body } = await api.delete(`/api/titles/${id}`);

      expect(body).toEqual({
        success: false,
        message: 'Erro ao excluir título',
      });
      expect(log).toHaveBeenCalled();
    });

    it('refuses, losing nothing, when a user has progress on the title', async () => {
      const user = await app.fixtures.user();
      const title = await app.fixtures.title({ volumes: 2 });
      await app.fixtures.ownedVolume(user.id, title.volumes[1].id);

      const { body } = await api.delete(`/api/titles/${title.id}`);

      expect(body).toEqual({
        success: false,
        message:
          'Este título não pode ser excluído porque há usuários com progresso salvo nele',
      });
      expect(await findTitle(title.id)).toEqual(title);
      expect(await app.db.prisma.userVolume.count()).toBe(1);
    });
  });

  it.each([
    ['Dr. Stone!', 'dr-stone'],
    ['20th  Century - Boys', '20th-century-boys'],
  ])('turns the name "%s" into the slug "%s"', async (name, slug) => {
    const { id } = await app.fixtures.title();
    await api.put(`/api/titles/${id}`).send({ name }).expect(200);
    expect((await findTitle(id)).slug).toBe(slug);
  });
});
