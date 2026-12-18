import { Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';

describe('PrismaService.onModuleInit', () => {
  const originalEnv = { ...process.env };
  let logs: string[];
  let service: PrismaService;

  beforeEach(() => {
    logs = [];
    jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: string) => void logs.push(message));
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    // The test setup makes this a SQLite client, so it can connect in both modes.
    service = new PrismaService();
  });
  afterEach(async () => {
    await service.$disconnect();
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('says it uses SQLite in dev', async () => {
    await service.onModuleInit();
    expect(logs[0]).toContain('MODE=dev: connecting to local SQLite');
    expect(logs).toContain('✅ Database query test successful');
  });

  it('hides the password in prod', async () => {
    process.env.MODE = 'prod';
    process.env.DATABASE_URL = 'postgres://user:hunter2@db.example.com/app';
    await service.onModuleInit();
    expect(logs[0]).toContain('db.example.com');
    expect(logs.join()).not.toContain('hunter2');
  });

  it('needs DATABASE_URL in prod', async () => {
    process.env.MODE = 'prod';
    delete process.env.DATABASE_URL;
    await expect(service.onModuleInit()).rejects.toThrow(
      'DATABASE_URL is required',
    );
  });
});
