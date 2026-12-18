import { Fixtures } from './support/fixtures';
import { TestApp } from './support/test-app';

describe('Auth (e2e)', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await TestApp.start();
  });
  beforeEach(() => app.reset());
  afterAll(() => app?.stop());

  it('registers a USER whose token works and whose password is hashed', async () => {
    const { body } = await app
      .api()
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@example.com', password: 'secret123' })
      .expect(201);

    expect(body).toMatchObject({
      success: true,
      data: { user: { email: 'ana@example.com', roles: ['USER'] } },
    });

    const me = await app
      .api()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${body.data.access_token}`)
      .expect(200);
    expect(me.body.data.email).toBe('ana@example.com');

    const saved = await app.db.prisma.user.findUnique({
      where: { email: 'ana@example.com' },
    });
    expect(saved.password).not.toBe('secret123');
  });

  it('does not register the same email twice', async () => {
    const user = await app.fixtures.user();

    const { body } = await app
      .api()
      .post('/api/auth/register')
      .send({ name: 'Other', email: user.email, password: 'secret123' });

    expect(body.success).toBe(false);
    expect(await app.db.prisma.user.count()).toBe(1);
  });

  it('logs in with the right password only', async () => {
    const { email } = await app.fixtures.admin();
    const login = (password: string) =>
      app.api().post('/api/auth/login').send({ email, password });

    const ok = await login(Fixtures.PASSWORD);
    expect(ok.body.data.user.roles).toEqual(['ADMIN']);

    const wrong = await login('wrong-password');
    expect(wrong.body.success).toBe(false);
    expect(wrong.body.data).toBeUndefined();
  });

  it.each([
    ['register', { name: '' }, 'Informe o nome'],
    ['register', { name: 1 }, 'Informe o nome'],
    ['register', { email: '' }, 'Informe um e-mail válido'],
    [
      'register',
      { password: ['1', '2', '3', '4', '5', '6'] },
      'A senha deve ter pelo menos 6 caracteres',
    ],
    ['register', { email: 'a@b' }, 'Informe um e-mail válido'],
    [
      'register',
      { password: '12345' },
      'A senha deve ter pelo menos 6 caracteres',
    ],
    ['register', { role: 'ADMIN' }, 'Campo não permitido: role'],
    ['login', { name: undefined, email: 'a@b' }, 'Informe um e-mail válido'],
    ['login', { name: undefined, password: '' }, 'Informe a senha'],
    ['login', { name: undefined, password: 1 }, 'Informe a senha'],
  ])('%s explains what is wrong with %j', async (route, change, message) => {
    const { body } = await app
      .api()
      .post(`/api/auth/${route}`)
      .send({
        name: 'Ana',
        email: 'ana@example.com',
        password: 'secret123',
        ...change,
      })
      .expect(400);
    expect(body.message).toEqual([message]);
  });

  it('requires a token for the profile', async () => {
    await app.api().get('/api/auth/me').expect(401);
  });
});
