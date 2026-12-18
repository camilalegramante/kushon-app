// Reports how many of the new or changed lines are run by tests. Run it through
// `npm run test:new-lines`, which measures coverage first. New means different from
// origin/main, or from the commit given as the argument; uncommitted files count.
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { readNewLines, root } from './new-lines.mjs';

const TARGET = 100;
const MINIMUM = 95;

/** file -> Map(line -> times run), only for lines with code. */
function readCoverage() {
  const coverage = new Map();
  for (const workspace of ['backend', 'frontend']) {
    const lcov = join(root, workspace, 'coverage', 'lcov.info');
    if (!existsSync(lcov)) throw new Error(`${lcov} not found: run "npm run test:new-lines"`);
    let lines;
    for (const row of readFileSync(lcov, 'utf8').split('\n')) {
      if (row.startsWith('SF:')) {
        lines = new Map();
        coverage.set(relative(root, resolve(root, workspace, row.slice(3))), lines);
      } else if (row.startsWith('DA:')) {
        const [line, hits] = row.slice(3).split(',').map(Number);
        lines.set(line, hits);
      }
    }
  }
  return coverage;
}

const coverage = readCoverage();
let total = 0;
let covered = 0;
for (const [file, lines] of readNewLines(process.argv[2])) {
  const hits = coverage.get(file);
  if (!hits) continue; // tests, scripts and configuration
  const code = lines.filter((line) => hits.has(line));
  const missed = code.filter((line) => hits.get(line) === 0);
  total += code.length;
  covered += code.length - missed.length;
  if (missed.length > 0) console.log(`${file}: not covered: ${missed.join(', ')}`);
}

const percent = total === 0 ? 100 : (covered / total) * 100;
console.log(`New lines covered: ${covered} of ${total} (${percent.toFixed(1)}%). Target ${TARGET}%, minimum ${MINIMUM}%.`);
if (percent < MINIMUM) process.exit(1);
