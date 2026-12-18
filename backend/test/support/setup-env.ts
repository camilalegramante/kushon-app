// Runs before each test file's imports. Values set here win over backend/.env.
import { TEST_DB, TEST_UPLOADS_DIR } from './paths';

process.env.MODE = 'dev';
process.env.SQLITE_URL = `file:${TEST_DB}`;
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
process.env.UPLOADS_DIR = TEST_UPLOADS_DIR;
