// Runs Stryker on the new or changed lines only, through `npm run test:mutation:new-lines`.
// Optional arguments: a workspace (backend or frontend) and the commit to compare with.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { readNewLines, root } from './new-lines.mjs';

const args = process.argv.slice(2);
const workspaces = ['backend', 'frontend'].filter((name) => args[0] === name || !['backend', 'frontend'].includes(args[0]));
const ref = args.find((arg) => !['backend', 'frontend'].includes(arg));
const isTested = (file) => file.includes('/src/') && !/\.(spec|test|d)\.tsx?$/.test(file) && !file.includes('/src/test/') && !/\/main\.tsx?$/.test(file);

/** [3, 4, 5, 9] -> ['3-5', '9-9'] */
function toRanges(lines) {
  const ranges = [];
  for (const line of lines) {
    const last = ranges.at(-1);
    if (last && line === last[1] + 1) last[1] = line;
    else ranges.push([line, line]);
  }
  return ranges.map(([start, end]) => `${start}-${end}`);
}

const newLines = readNewLines(ref);
let failed = false;
for (const workspace of workspaces) {
  const mutate = [...newLines]
    .filter(([file, lines]) => file.startsWith(`${workspace}/`) && isTested(file) && lines.length > 0)
    .flatMap(([file, lines]) => toRanges(lines).map((range) => `${file.slice(workspace.length + 1)}:${range}`));
  if (mutate.length === 0) {
    console.log(`${workspace}: no new lines to mutate`);
    continue;
  }
  console.log(`\n=== ${workspace}`);
  const { status } = spawnSync('npm', ['run', 'test:mutation', '--', '--mutate', mutate.join(',')], { cwd: join(root, workspace), stdio: 'inherit' });
  failed ||= status !== 0;
}
process.exit(failed ? 1 : 0);
