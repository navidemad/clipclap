import { nextVersion } from '../ci/versions.mjs';
import { gh, snapshot } from './depot.mjs';
import { plan, prepare } from './preparer.mjs';
import { api, asset, release, signed } from './publication.mjs';
import { exeName } from './qualifier.mjs';

const [command, ...extra] = process.argv.slice(2);
if (!['status', 'preview', 'minor', 'patch', 'publish'].includes(command) || extra.length) {
  throw new Error('Usage : bun run release preview|status|patch|minor|publish');
}
const state = snapshot();
console.log(`Canal signé ${state.channel} · main ${state.pkg.version} (${state.base.slice(0, 8)})`);
if (state.pr) console.log(`PR en cours : ${state.pr.url}`);
if (state.pending) console.log(`À publier : ${state.pending}`);
if (command === 'publish') {
  if (!state.pending) throw new Error('Aucune PR de release fusionnée à publier.');
  console.log(gh('workflow', 'run', 'publier.yml', '--ref', 'main', '-f', `commit=${state.pending}`));
} else if (command === 'status') {
  const app = release(`coquille-v${state.channel}`);
  if (!app || app.draft) throw new Error('Release du canal absente.');
  signed(app, 'coquille', state.channel, 'canal-coquille');
  asset(app, exeName(state.channel));
  const latest = api('releases/latest').tag_name;
  console.log(`1 installateur Windows vérifié · dernière release GitHub ${latest}`);
  if (latest !== app.tag_name) throw new Error('Le canal et la dernière release diffèrent.');
  if (state.pending) {
    const run = api('actions/workflows/publier.yml/runs?per_page=5').workflow_runs.find((r) => r.display_title.endsWith(state.pending));
    if (run) console.log(`${run.conclusion || run.status} · ${run.html_url}`);
  }
} else {
  const proposal = plan(state, command === 'preview' ? 'minor' : command);
  if (command === 'preview') console.log(`Patch ${nextVersion(state.pkg.version, 'patch')} · Mineure ${proposal.version}`);
  console.log(proposal.text);
  if (command !== 'preview') prepare(state, proposal);
}
