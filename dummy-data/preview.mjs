// Read-only preview. Place dummy-data/ at the root of the project, beside server/.
// node dummy-data/preview.mjs [ISO timestamp including Z or an explicit offset]
import {simulate} from './simulation.mjs';
const at = process.argv.slice(2).find(arg=>arg!=='--snapshot');
const {report}=simulate(at);
console.log(JSON.stringify(report,null,2));
