import { common, quick } from '../scripts/stryker.shared.mjs';

/** Quick mutation testing; stryker.full.config.mjs has the full one. Covers the code behind the admin routes. Override with `--mutate <files>`. */
export default {
  ...common,
  ...quick,
  testRunner: 'jest',
  jest: { configFile: 'jest.config.json' },
  coverageAnalysis: 'perTest',
  mutate: [
    'src/application/dtos/create-publisher.dto.ts',
    'src/application/dtos/create-title.dto.ts',
    'src/application/dtos/update-title.dto.ts',
    'src/application/services/notification.service.ts',
    'src/application/dtos/auth/*.ts',
    'src/config/app-mode.ts',
    'src/config/configure-app.ts',
    'src/infra/config/multer.config.ts',
    'src/infra/database/postgres-options.ts',
    'src/infra/database/prisma-client.ts',
    'src/infra/repositories/publisher.repository.ts',
    'src/infra/repositories/title.repository.ts',
    'src/presentation/controllers/publisher.controller.ts',
    'src/presentation/controllers/title.controller.ts',
    'src/presentation/guards/*.ts',
    'src/presentation/interceptors/*.ts',
    'src/presentation/pipes/*.ts',
  ],
  // Jest grows with every run, because of --experimental-vm-modules.
  maxTestRunnerReuse: 10,
};
