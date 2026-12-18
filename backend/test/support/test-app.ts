import type { INestApplication, Type } from '@nestjs/common';
import { existsSync, readdirSync, rmSync } from 'fs';
import type { App } from 'supertest/types';
import { Fixtures } from './fixtures';
import { TEST_UPLOADS_DIR } from './paths';
import { TestDatabase } from './test-database';

/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Loaded on first use instead of with imports: mutation testing opens every test file
 * hundreds of times, mostly to skip its tests, and loading the app takes most of that time.
 */
const load = {
  app: () =>
    require('../../src/app.module') as typeof import('../../src/app.module'),
  config: () =>
    require('../../src/config/configure-app') as typeof import('../../src/config/configure-app'),
  email: () =>
    require('../../src/application/services/email.service') as typeof import('../../src/application/services/email.service'),
  jwt: () => require('@nestjs/jwt') as typeof import('@nestjs/jwt'),
  testing: () => require('@nestjs/testing') as typeof import('@nestjs/testing'),
  request: () => require('supertest') as typeof import('supertest'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * The real application on a TestDatabase. Only email sending is faked.
 *
 *   beforeAll(async () => { app = await TestApp.start(); });
 *   beforeEach(() => app.reset());
 *   afterAll(() => app?.stop());
 */
export class TestApp {
  private constructor(
    private readonly nest: INestApplication<App>,
    readonly db: TestDatabase,
    readonly fixtures: Fixtures,
    /** Calls to EmailService.sendNewVolumeNotification. */
    readonly sendEmail: jest.Mock,
  ) {}

  static async start(): Promise<TestApp> {
    const db = await TestDatabase.create();
    const sendEmail = jest.fn().mockResolvedValue(undefined);

    const module = await load
      .testing()
      .Test.createTestingModule({ imports: [load.app().AppModule] })
      .overrideProvider(load.email().EmailService)
      .useValue({ sendNewVolumeNotification: sendEmail })
      .compile();

    const nest = module.createNestApplication<INestApplication<App>>({
      logger: ['error', 'warn'],
    });
    load.config().configureApp(nest);
    await nest.init();

    return new TestApp(nest, db, new Fixtures(db.prisma), sendEmail);
  }

  /** Empties the database and the uploads folder, and forgets sent emails. */
  async reset(): Promise<void> {
    this.sendEmail.mockReset().mockResolvedValue(undefined);
    rmSync(TEST_UPLOADS_DIR, { recursive: true, force: true });
    await this.db.reset();
  }

  async stop(): Promise<void> {
    await this.nest.close();
    await this.db.close();
    rmSync(TEST_UPLOADS_DIR, { recursive: true, force: true });
  }

  /** Names of the files saved by uploads since the last reset. */
  uploads(): string[] {
    return existsSync(TEST_UPLOADS_DIR) ? readdirSync(TEST_UPLOADS_DIR) : [];
  }

  /** A provider of the running app, e.g. to make it fail with jest.spyOn. */
  get<T>(provider: Type<T>): T {
    return this.nest.get(provider, { strict: false });
  }

  /** Every registered route, as "METHOD /path"; "ALL" for handlers of every method. */
  routes(): string[] {
    const { router } = this.nest.getHttpAdapter().getInstance() as {
      router: {
        stack: { route?: { path: string; methods: Record<string, boolean> } }[];
      };
    };
    return router.stack.flatMap(({ route }) => {
      if (!route) return [];
      const methods = Object.keys(route.methods);
      const label = methods.length > 10 ? ['all'] : methods;
      return label.map((method) => `${method.toUpperCase()} ${route.path}`);
    });
  }

  /** Supertest client. Pass a user to send requests as them. */
  api(user?: { id: string; email: string }) {
    const agent = load.request().agent(this.nest.getHttpServer());
    if (user) {
      const token = this.nest
        .get(load.jwt().JwtService, { strict: false })
        .sign({ sub: user.id, email: user.email });
      agent.set('Authorization', `Bearer ${token}`);
    }
    return agent;
  }
}
