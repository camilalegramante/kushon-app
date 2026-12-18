// Complements Stryker, which never removes decorators although they carry the access
// rules and validation. Deletes one decorator at a time, in a copy of the backend, and
// reports the deletions that no test notices. Run with `npm run test:mutation:decorators`.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ts = require('typescript');

const DEFAULT_FILES = [
  'src/presentation/controllers/title.controller.ts',
  'src/presentation/controllers/publisher.controller.ts',
  'src/application/dtos/auth/login.dto.ts',
  'src/application/dtos/auth/register.dto.ts',
  'src/application/dtos/create-publisher.dto.ts',
  'src/application/dtos/create-title.dto.ts',
  'src/application/dtos/update-title.dto.ts',
];

// Optionally pass the files to check, relative to backend/.
const FILES = process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_FILES;

const backend = path.join(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kushon-decorators-'));
const sandbox = path.join(tempDir, 'backend');
process.on('exit', () => fs.rmSync(tempDir, { recursive: true, force: true }));

fs.mkdirSync(sandbox, { recursive: true });
for (const entry of [
  'src',
  'test',
  'prisma',
  'scripts',
  'generated',
  'package.json',
  'jest.config.json',
  'prisma.config.mjs',
  'prisma.sqlite.config.mjs',
  'tsconfig.json',
]) {
  const from = path.join(backend, entry);
  if (fs.existsSync(from)) {
    fs.cpSync(from, path.join(sandbox, entry), { recursive: true });
  }
}
fs.symlinkSync(
  path.join(backend, '..', 'node_modules'),
  path.join(tempDir, 'node_modules'),
);

/** The tests most likely to notice; the whole suite only confirms a survivor. */
function likelyTests(file) {
  return file.includes('/auth')
    ? ['auth', 'access-control']
    : ['titles', 'publishers', 'access-control'];
}

function testsPass(testFiles = []) {
  const { status, signal, error } = spawnSync(
    process.execPath,
    [
      require.resolve('jest/bin/jest'),
      ...testFiles,
      '--silent',
      '--runInBand',
      '--bail',
    ],
    { cwd: sandbox, stdio: 'ignore' },
  );
  if (error) throw error;
  // E.g. out of memory: says nothing about the tests, so do not count it as noticed.
  if (signal) throw new Error(`Jest was killed by ${signal}`);
  return status === 0;
}

function findDecorators(source) {
  const file = ts.createSourceFile(
    'f.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const found = [];
  const visit = (node) => {
    if (ts.isDecorator(node)) {
      found.push({
        start: node.getStart(),
        end: node.getEnd(),
        text: node.getText().replace(/\s+/g, ' '),
        line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

if (!testsPass()) {
  console.error('The tests must pass before mutating anything.');
  process.exit(1);
}

let total = 0;
const survivors = [];
for (const file of FILES) {
  const target = path.join(sandbox, file);
  const source = fs.readFileSync(target, 'utf8');
  for (const { start, end, text, line } of findDecorators(source)) {
    total++;
    fs.writeFileSync(target, source.slice(0, start) + source.slice(end));
    const survived = testsPass(likelyTests(file)) && testsPass();
    if (survived) survivors.push(`${file}:${line} ${text}`);
    console.log(
      `${survived ? 'SURVIVED' : 'killed  '} ${file}:${line} ${text}`,
    );
  }
  fs.writeFileSync(target, source);
}

console.log(
  `\n${total - survivors.length} of ${total} removed decorators were noticed.`,
);
if (survivors.length > 0) {
  console.log(`Not noticed:\n  ${survivors.join('\n  ')}`);
  process.exit(1);
}
