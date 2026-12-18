import { full } from '../scripts/stryker.shared.mjs';
import quickConfig from './stryker.config.mjs';

/** Every mutation. Slow: for releases, package upgrades or a periodic check. */
export default { ...quickConfig, ...full };
