import { common, quick } from '../scripts/stryker.shared.mjs';

/** Quick mutation testing; stryker.full.config.mjs has the full one. Override with `--mutate <files>`. */
export default {
  ...common,
  ...quick,
  testRunner: 'vitest',
  mutate: [
    'src/utils/errors.ts',
    'src/services/api.ts',
    'src/contexts/AuthContext.tsx',
  ],
};
