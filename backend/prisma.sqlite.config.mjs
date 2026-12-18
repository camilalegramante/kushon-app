import { join } from 'path';
import { defineConfig } from 'prisma/config';

// Prisma CLI settings for the local SQLite database (MODE=dev) and the tests.
// Never reads DATABASE_URL. The tests set SQLITE_URL to use their own file.
export default defineConfig({
  schema: 'prisma/schema.sqlite.prisma',
  datasource: {
    url:
      process.env.SQLITE_URL ??
      `file:${join(import.meta.dirname, '..', 'kushon.db')}`,
  },
});
