/** Settings shared by the Stryker configurations of both workspaces. */
export const common = {
  ignorePatterns: ['dist', 'uploads', 'coverage', '.env', 'reports'],
  // Later runs only redo what changed.
  incremental: true,
  // More runners at once exhaust a 4 GB machine.
  concurrency: 1,
  reporters: ['clear-text', 'html', 'json'],
  clearTextReporter: { logTests: false, reportTests: false },
  thresholds: { high: 95, low: 90, break: 90 },
};

/**
 * Default: the mutations that found real gaps in the tests, such as changed conditions, query
 * filters, flags and operators. Left out are blanked texts, lists and whole blocks, which mostly
 * find log messages, and code that runs on import, because each of those needs every test.
 */
export const quick = {
  mutator: {
    excludedMutations: ['StringLiteral', 'ArrayDeclaration', 'BlockStatement'],
  },
  ignoreStatic: true,
};

/** Every mutation, with its own reports: reports/mutation-full. */
export const full = {
  mutator: { excludedMutations: [] },
  ignoreStatic: false,
  incrementalFile: 'reports/stryker-incremental-full.json',
  htmlReporter: { fileName: 'reports/mutation-full/mutation.html' },
  jsonReporter: { fileName: 'reports/mutation-full/mutation.json' },
};
