import { TestApp } from './support/test-app';

// Every route in the app must be in exactly one of these lists.
// The request logger, which runs before every route.
const MIDDLEWARE = ['ALL /api'];
const PUBLIC = [
  'POST /api/auth/register',
  'POST /api/auth/login',
  'GET /api/titles',
  'GET /api/titles/:id',
  'GET /api/titles/:id/volumes',
  'GET /api/publishers',
];
const LOGGED_IN = [
  'GET /api/auth/me',
  'GET /api/user/titles/:titleId/volumes',
  'PUT /api/user/titles/:titleId/volumes',
  'GET /api/user/titles/:titleId/notifications',
  'PUT /api/user/titles/:titleId/notifications',
];
const ADMIN = [
  'POST /api/titles',
  'PUT /api/titles/:id',
  'DELETE /api/titles/:id',
  'POST /api/publishers',
];

describe('Access control (e2e)', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await TestApp.start();
  });
  beforeEach(() => app.reset());
  afterAll(() => app?.stop());

  const call = (route: string, user?: { id: string; email: string }) => {
    const [method, path] = route.split(' ');
    const url = path.replace(/:\w+/g, 'some-id');
    return app.api(user)[method.toLowerCase() as 'get'](url);
  };

  it('classifies every route', () => {
    expect(app.routes().sort()).toEqual(
      [...MIDDLEWARE, ...PUBLIC, ...LOGGED_IN, ...ADMIN].sort(),
    );
  });

  it.each(PUBLIC)('%s is open to anonymous visitors', async (route) => {
    const { status } = await call(route);
    expect([401, 403]).not.toContain(status);
  });

  it.each([...LOGGED_IN, ...ADMIN])('%s rejects anonymous', async (route) => {
    await call(route).expect(401);
  });

  it.each([...LOGGED_IN, ...ADMIN])(
    '%s rejects an invalid token',
    async (route) => {
      await call(route).set('Authorization', 'Bearer not-a-token').expect(401);
    },
  );

  it.each(LOGGED_IN)('%s accepts a regular user', async (route) => {
    const { status } = await call(route, await app.fixtures.user());
    expect([401, 403]).not.toContain(status);
  });

  it.each(ADMIN)('%s rejects a regular user', async (route) => {
    const { body } = await call(route, await app.fixtures.user()).expect(403);
    expect(body.message).toBe('Acesso restrito a administradores');
  });

  it.each(ADMIN)('%s accepts an admin', async (route) => {
    const { status } = await call(route, await app.fixtures.admin());
    expect([401, 403]).not.toContain(status);
  });

  it.each(ADMIN)('%s rejects a user without roles', async (route) => {
    const user = await app.fixtures.user({ userRoles: undefined });
    await call(route, user).expect(403);
  });

  it('accepts an admin who also has the USER role', async () => {
    const admin = await app.fixtures.user({
      userRoles: { create: [{ role: 'USER' }, { role: 'ADMIN' }] },
    });
    const { status } = await call('POST /api/publishers', admin);
    expect(status).not.toBe(403);
  });

  it('applies role changes and account removal to tokens already issued', async () => {
    const admin = await app.fixtures.admin();
    const publisher = { name: 'Panini' };
    const api = app.api(admin);

    await app.db.prisma.userRole.deleteMany({ where: { userId: admin.id } });
    await api.post('/api/publishers').send(publisher).expect(403);

    await app.db.prisma.user.delete({ where: { id: admin.id } });
    await api.post('/api/publishers').send(publisher).expect(401);
    expect(await app.db.prisma.publisher.count()).toBe(0);
  });
});
