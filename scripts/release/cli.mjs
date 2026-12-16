import { nextVersion } from '../ci/versions.mjs';
import { snapshot } from './depot.mjs';
import { plan, prepare } from './preparer.mjs';

const [command, ...extra] = process.argv.slice(2);
if (!['status', 'preview', 'minor', 'patch'].includes(command) || extra.length) {
  throw new Error('Usage : bun run release preview|status|patch|minor');
}
const state = snapshot();
console.log(`Canal signé ${state.channel} · main ${state.pkg.version} (${state.base.slice(0, 8)})`);
if (state.pr) console.log(`PR en cours : ${state.pr.url}`);
if (state.pending) console.log(`À publier : ${state.pending}`);
if (command !== 'status') {
  const proposal = plan(state, command === 'preview' ? 'minor' : command);
  if (command === 'preview') console.log(`Patch ${nextVersion(state.pkg.version, 'patch')} · Mineure ${proposal.version}`);
  console.log(proposal.text);
  if (command !== 'preview') prepare(state, proposal);
}
