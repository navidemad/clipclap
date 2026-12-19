import { execFileSync } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CLES } from '../../desktop/src/cles.ts';
import { verifierIndex } from '../../desktop/src/index-signe.ts';
import { empreinteOutils } from '../../desktop/src/outils-recette.ts';
import { channelVersion, gh, git, repo } from './depot.mjs';
import { api, asset, candidate, checkTarget, digest, inputs, proof, release, signed, staged, upload } from './publication.mjs';
import { archiveSources, assembleTarget, exeName, sourceName } from './qualifier.mjs';

const key = process.env.STUDIO_UPDATE_KEY;
if (import.meta.main) delete process.env.STUDIO_UPDATE_KEY;

function download(dir, entry, name) {
  const file = asset(entry, name);
  const path = join(dir, name);
  const fd = openSync(path, 'wx');
  try {
    execFileSync(
      'gh',
      ['api', `repos/${repo}/releases/assets/${file.id}`, '-H', 'Accept: application/octet-stream', '--allow-escape-sequences'],
      {
        stdio: ['ignore', fd, 'inherit'],
      },
    );
  } finally {
    closeSync(fd);
  }
  if (digest(path) !== file.digest) throw new Error(`Téléchargement altéré : ${name}`);
}

function sign(dir, canal, version) {
  if (!key) throw new Error('Clé de signature absente.');
  execFileSync('bun', ['desktop/publier.ts', canal, dir, version], {
    stdio: 'inherit',
    env: { ...process.env, STUDIO_UPDATE_KEY: key, GH_TOKEN: undefined },
  });
}

// Les brouillons ne sont créés qu'après la qualification. Une reprise ne modifie jamais une release publique.
function draft(tag, sha, title, notes, dir, files) {
  const entry = release(tag);
  checkTarget(tag, sha, entry);
  if (!entry) {
    const path = join(dir, 'notes.md');
    writeFileSync(path, notes);
    gh('release', 'create', tag, '--draft', '--target', sha, '--title', title, '--notes-file', path, '--latest=false');
  } else if (!entry.draft) return;
  upload(tag, dir, files);
}

export function verifyLot(plan, dir, expected, installer) {
  const local = proof(plan, (name) => digest(join(dir, name)));
  if (local !== expected || digest(join(dir, exeName(plan.version))) !== installer)
    throw new Error('Les fichiers reçus diffèrent des fichiers qualifiés sous Windows.');
}

function finish(plan, expected, dir) {
  verifyLot(plan, dir, expected, process.env.INSTALLATEUR);
  const known = release(plan.toolsTag);
  if (!known || known.draft) {
    draft(
      plan.toolsTag,
      plan.sha,
      `Outils IA ${plan.id}`,
      'FFmpeg et ffprobe 8.1.4, © les développeurs de FFmpeg, sous GPL v3 ou ultérieure, sans garantie. Sources et licences dans sources-ffmpeg-montage-8.1.4.tar.gz.',
      dir,
      plan.tools,
    );
  }
  draft(plan.appTag, plan.sha, `ClipClap ${plan.version}`, plan.text, dir, plan.sources);
  const { app, tools } = staged(plan, expected);
  if (tools.draft) {
    sign(dir, 'outils', plan.id);
    gh('release', 'upload', plan.toolsTag, '--clobber', join(dir, 'outils.json'));
    gh('release', 'edit', plan.toolsTag, '--draft=false', '--latest=false');
  }
  signed(release(plan.toolsTag), 'outils', plan.id);
  const exe = exeName(plan.version);
  if (app.draft) {
    sign(dir, 'coquille', plan.version);
    gh('release', 'upload', plan.appTag, '--clobber', join(dir, exe), join(dir, 'coquille.json'));
    const ready = staged(plan, expected).app;
    for (const name of [exe, 'coquille.json']) {
      if (asset(ready, name).digest !== digest(join(dir, name))) throw new Error(`Envoi incomplet : ${name}`);
    }
    const notes = join(dir, 'notes.md');
    writeFileSync(
      notes,
      `${plan.text}\n\nWindows x64 • Lance le fichier EXE.\nUne app installée se met à jour seule.\n\nLe Studio utilise [FFmpeg](https://ffmpeg.org), © les développeurs de FFmpeg, sans garantie. Pour la lecture, Electron charge une bibliothèque sous LGPL 2.1 ou ultérieure. Les sources et le correctif sont dans ${sourceName('.')}, les avis dans contenu/licences. Pour le montage, FFmpeg et ffprobe 8.1.4 sont des programmes distincts sous GPL 3 ou ultérieure. [Sources et licences des outils](https://github.com/${repo}/releases/tag/${plan.toolsTag})\n`,
    );
    gh('release', 'edit', plan.appTag, '--notes-file', notes, '--draft=false', '--latest');
  } else download(dir, app, 'coquille.json');
  const published = staged(plan, expected).app;
  signed(published, 'coquille', plan.version);
  if (api('releases/latest').tag_name !== plan.appTag) throw new Error('La dernière release ne correspond pas au Studio.');
  // gh --clobber retire l’ancien fichier avant d’envoyer le nouveau. Ne jamais écraser une publication concurrente en cas de panne.
  const backup = join(dir, 'ancien');
  mkdirSync(backup);
  download(backup, release('canal-coquille'), 'coquille.json');
  const previous = join(backup, 'coquille.json');
  if (verifierIndex(readFileSync(previous, 'utf8'), CLES, 'coquille').version !== plan.channel)
    throw new Error('Le canal a changé pendant la publication.');
  replaceChannel(join(dir, 'coquille.json'), previous);
  if (channelVersion() !== plan.version) throw new Error('Le canal ne confirme pas la publication.');
}

export function replaceChannel(current, previous) {
  try {
    gh('release', 'upload', 'canal-coquille', '--clobber', current);
  } catch (error) {
    if (!release('canal-coquille').assets.some((f) => f.name === 'coquille.json')) gh('release', 'upload', 'canal-coquille', previous);
    throw error;
  }
}

if (import.meta.main) {
  const [step, dir] = process.argv.slice(2);
  const { COMMIT, EMPREINTE, GITHUB_REF } = process.env;
  const last = git('log', '-1', '--first-parent', '--format=%H', 'HEAD', '--', 'CHANGELOG.md').trim();
  if (GITHUB_REF !== 'refs/heads/main' || !last || last !== COMMIT) throw new Error('Release absente ou remplacée sur main.');
  if (git('rev-parse', 'HEAD').trim() !== COMMIT) throw new Error('Révision inattendue.');
  const id = empreinteOutils('scripts/acp');
  if (step === 'empreinte') {
    const { version } = JSON.parse(readFileSync('desktop/package.json', 'utf8'));
    const hash = (name) => digest(join(dir, name));
    appendFileSync(process.env.GITHUB_OUTPUT, `lot=${proof(inputs(COMMIT, id), hash)}\nexe=${hash(exeName(version))}\n`);
  } else if (step === 'preparer') {
    const plan = candidate();
    const tools = release(plan.toolsTag);
    const app = release(plan.appTag);
    checkTarget(plan.appTag, plan.sha, app);
    if (app && !app.draft) {
      signed(app, 'coquille', plan.version);
      mkdirSync(dir);
      download(dir, app, sourceName('.'));
    } else execFileSync('bash', ['desktop/outils/sources-electron.sh', dir], { stdio: 'inherit' });
    if (tools && !tools.draft) {
      signed(tools, 'outils', plan.id);
      for (const name of plan.tools) download(dir, tools, name);
    } else appendFileSync(process.env.GITHUB_OUTPUT, 'compiler=true\n');
  } else if (step === 'assembler') {
    const video = resolve('video');
    if (!existsSync(video)) throw new Error('Compilation Windows absente.');
    assembleTarget(process.cwd(), resolve(dir), id, video, 'win32-x64');
    archiveSources(video, resolve(dir));
  } else if (step === 'publier') finish(candidate(), EMPREINTE, dir);
  else throw new Error('Étape inconnue.');
}
