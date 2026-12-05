import { loadAllFromDisk } from '../tests/helpers';
import { verifyLevels } from '../src/levels/verify';

const { levels, index } = loadAllFromDisk();
const errs = verifyLevels(levels, index);
if (errs.length) {
  console.error(errs.slice(0, 50).join('\n'));
  console.error(`${errs.length} problem(s)`);
  process.exit(1);
}
console.log(`ok: ${levels.length} levels`);
