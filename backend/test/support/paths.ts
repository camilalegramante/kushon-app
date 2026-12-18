import { tmpdir } from 'os';
import { join } from 'path';

export const BACKEND_DIR = join(__dirname, '..', '..');
const ROOT_DIR = join(BACKEND_DIR, '..');

/** Empty, migrated database built once per run and copied for each test file. */
export const TEMPLATE_DB = join(ROOT_DIR, 'kushon.test-template.db');

/** One database per Jest worker, so test files can run in parallel. */
export const TEST_DB = join(
  ROOT_DIR,
  `kushon.test-${process.env.JEST_WORKER_ID ?? '1'}.db`,
);

/** Never the real backend/uploads, which is tracked by git. */
export const TEST_UPLOADS_DIR = join(
  tmpdir(),
  `kushon-test-uploads-${process.pid}`,
);
