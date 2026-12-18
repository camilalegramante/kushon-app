import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { getAppMode } from './app-mode';

describe('getAppMode', () => {
  const original = process.env.MODE;
  afterEach(() => {
    process.env.MODE = original;
  });

  it.each([
    ['dev', 'dev'],
    ['prod', 'prod'],
    ['', 'prod'],
    [undefined, 'prod'],
  ])('MODE=%s means %s', (mode, expected) => {
    if (mode === undefined) delete process.env.MODE;
    else process.env.MODE = mode;
    expect(getAppMode()).toBe(expected);
  });

  it('refuses other values', () => {
    process.env.MODE = 'staging';
    expect(() => getAppMode()).toThrow(
      'Invalid MODE "staging": expected "dev" or "prod"',
    );
  });
});

describe('importing app-mode', () => {
  const originalDir = process.cwd();
  let dir: string;
  let loadEnvFile: jest.SpyInstance;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kushon-env-'));
    process.chdir(dir);
    loadEnvFile = jest.spyOn(process, 'loadEnvFile').mockImplementation();
    jest.resetModules();
  });
  afterEach(() => {
    process.chdir(originalDir);
    rmSync(dir, { recursive: true });
    loadEnvFile.mockRestore();
  });

  it('loads .env when there is one', () => {
    writeFileSync('.env', 'A=1');
    jest.requireActual('./app-mode');
    expect(loadEnvFile).toHaveBeenCalledWith('.env');
  });

  it('works without .env, as in production', () => {
    jest.requireActual('./app-mode');
    expect(loadEnvFile).not.toHaveBeenCalled();
  });
});
