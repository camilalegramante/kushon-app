import { postgresOptions } from './postgres-options';

const heroku = 'postgres://user:p%40ss@ec2-1.compute.amazonaws.com:5432/db';

describe('postgresOptions', () => {
  it('encrypts remote connections and accepts self-signed certificates', () => {
    expect(postgresOptions(heroku)).toEqual({
      connectionString: heroku,
      connectionTimeoutMillis: 5000,
      ssl: { rejectUnauthorized: false },
    });
  });

  it('does the same for sslmode=require, which pg would treat as strict', () => {
    expect(postgresOptions(`${heroku}?sslmode=require&schema=app`)).toEqual({
      connectionString: `${heroku}?schema=app`,
      connectionTimeoutMillis: 5000,
      ssl: { rejectUnauthorized: false },
    });
    expect(
      postgresOptions('postgres://u@localhost/db?sslmode=require').ssl,
    ).toEqual({ rejectUnauthorized: false });
  });

  it.each(['verify-ca', 'verify-full'])('lets pg handle sslmode=%s', (mode) => {
    const url = `${heroku}?sslmode=${mode}`;
    expect(postgresOptions(url)).toEqual({
      connectionString: url,
      connectionTimeoutMillis: 5000,
    });
  });

  it.each([
    `${heroku}?sslmode=disable`,
    'postgres://u@localhost:5432/db',
    'postgres://u@127.0.0.1/db',
    'postgres://u@[::1]/db',
  ])('does not encrypt %s', (url) => {
    const options = postgresOptions(url);
    expect(options.ssl).toBe(false);
    expect(options.connectionString).toBe(url.replace('?sslmode=disable', ''));
  });
});
