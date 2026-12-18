import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

/**
 * file -> numbers of the lines that differ from origin/main, or from the given commit.
 * Uncommitted and untracked files count.
 */
export function readNewLines(ref = 'origin/main') {
  const base = git('merge-base', 'HEAD', ref).trim();
  const added = new Map();
  let lines;
  for (const row of git('diff', '-U0', '--no-color', '--no-ext-diff', base, '--', '*.ts', '*.tsx').split('\n')) {
    if (row.startsWith('+++ ')) {
      lines = [];
      added.set(row.slice('+++ b/'.length), lines);
    }
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(row);
    if (hunk) {
      const [start, count] = [Number(hunk[1]), Number(hunk[2] ?? 1)];
      for (let i = 0; i < count; i++) lines.push(start + i);
    }
  }
  for (const file of git('ls-files', '--others', '--exclude-standard', '--', '*.ts', '*.tsx').split('\n').filter(Boolean)) {
    const { length } = readFileSync(join(root, file), 'utf8').split('\n');
    added.set(file, Array.from({ length }, (_, i) => i + 1));
  }
  return added;
}

