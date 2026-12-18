import { TestApp } from './support/test-app';

describe('User collection (e2e)', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await TestApp.start();
  });
  beforeEach(() => app.reset());
  afterAll(() => app?.stop());

  it('requires a token', async () => {
    const title = await app.fixtures.title();
    await app.api().get(`/api/user/titles/${title.id}/volumes`).expect(401);
    await app
      .api()
      .get(`/api/user/titles/${title.id}/notifications`)
      .expect(401);
  });

  it('shows each user only their own progress', async () => {
    const owner = await app.fixtures.user();
    const other = await app.fixtures.user();
    const title = await app.fixtures.title({ volumes: 2 });
    await app.fixtures.ownedVolume(owner.id, title.volumes[0].id);

    const owned = async (user: typeof owner) => {
      const { body } = await app
        .api(user)
        .get(`/api/user/titles/${title.id}/volumes`);
      return body.data.map((v) => v.owned);
    };

    expect(await owned(owner)).toEqual([true, false]);
    expect(await owned(other)).toEqual([false, false]);
  });

  it('adds and removes owned volumes', async () => {
    const user = await app.fixtures.user();
    const title = await app.fixtures.title({ volumes: 2 });
    const [first, second] = title.volumes;
    await app.fixtures.ownedVolume(user.id, first.id);

    const { body } = await app
      .api(user)
      .put(`/api/user/titles/${title.id}/volumes`)
      .send({
        volumes: [
          { volumeId: first.id, owned: false },
          { volumeId: second.id, owned: true },
        ],
      });

    expect(body.success).toBe(true);
    const owned = await app.db.prisma.userVolume.findMany({
      where: { userId: user.id, owned: true },
    });
    expect(owned.map((v) => v.volumeId)).toEqual([second.id]);
  });

  it('rejects volumes from another title without saving anything', async () => {
    const user = await app.fixtures.user();
    const title = await app.fixtures.title({ volumes: 1 });
    const otherTitle = await app.fixtures.title({ volumes: 1 });

    const { body } = await app
      .api(user)
      .put(`/api/user/titles/${title.id}/volumes`)
      .send({
        volumes: [
          { volumeId: title.volumes[0].id, owned: true },
          { volumeId: otherTitle.volumes[0].id, owned: true },
        ],
      });

    expect(body.success).toBe(false);
    expect(await app.db.prisma.userVolume.count()).toBe(0);
  });

  it('turns email notifications on and off', async () => {
    const user = await app.fixtures.user();
    const title = await app.fixtures.title();
    const url = `/api/user/titles/${title.id}/notifications`;
    const enabled = async () =>
      (await app.api(user).get(url)).body.data.emailOnNewVolume;

    expect(await enabled()).toBe(false);
    await app.api(user).put(url).send({ emailOnNewVolume: true });
    expect(await enabled()).toBe(true);
    await app.api(user).put(url).send({ emailOnNewVolume: false });
    expect(await enabled()).toBe(false);
  });
});
