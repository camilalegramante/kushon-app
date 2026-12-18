import { Logger } from '@nestjs/common';
import { EnvironmentValidation } from './env.validation';

describe('EnvironmentValidation', () => {
  const originalEnv = { ...process.env };
  let logs: string[];

  beforeEach(() => {
    logs = [];
    const log = (message: string) => void logs.push(message);
    for (const level of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(log);
    }
    jest.spyOn(console, 'log').mockImplementation();
    process.env.JWT_SECRET = 'x'.repeat(32);
  });
  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  const validate = () => EnvironmentValidation.validate();

  it('does not need DATABASE_URL in dev', () => {
    process.env.MODE = 'dev';
    delete process.env.DATABASE_URL;

    expect(validate).not.toThrow();
    expect(logs).toContain('   Mode: dev');
    expect(logs).toContain(
      '🗄️  Database: local SQLite (kushon.db), DATABASE_URL is ignored',
    );
  });

  it('needs DATABASE_URL in prod', () => {
    process.env.MODE = 'prod';
    delete process.env.DATABASE_URL;
    expect(validate).toThrow(
      'Missing critical environment variables: DATABASE_URL',
    );
  });

  it('never logs the database password', () => {
    process.env.MODE = 'prod';
    process.env.DATABASE_URL = 'postgres://user:hunter2@db.example.com/app';

    expect(validate).not.toThrow();
    expect(logs).toContain('   Mode: prod');
    expect(logs.join()).toContain('db.example.com');
    expect(logs.join()).not.toContain('hunter2');
    expect(logs.join()).not.toContain('local SQLite');
  });

  it.each(['dev', 'prod'])('needs JWT_SECRET in %s', (mode) => {
    process.env.MODE = mode;
    process.env.DATABASE_URL = 'postgres://localhost/app';
    delete process.env.JWT_SECRET;
    expect(validate).toThrow(
      'Missing critical environment variables: JWT_SECRET',
    );
    process.env.JWT_SECRET = 'x'.repeat(31);
    expect(validate).toThrow('at least 32 characters');
  });
});
