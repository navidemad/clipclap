import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { CIBLES } from '../../desktop/src/outils-recette.ts';
import { channelVersion, gh, repo } from './depot.mjs';
import { asset, candidate, checkTarget, digest, proof, release, signed, staged, upload } from './publication.mjs';
import { assemble, qualify, sourceName, toolName } from './qualifier.mjs';

function draft(tag, sha, title, notes, dir, files) {
  const entry = release(tag);
  checkTarget(tag, sha, entry);
  if (!entry) {
    const path = join(dir, 'notes.md');
    writeFileSync(path, notes);
    gh('release', 'create', tag, '--draft', '--target', sha, '--title', title, '--notes-file', path, '--latest=false');
  }
  const missing = files.filter((name) => {
    const file = entry?.assets.find((f) => f.name === name);
    if (!file) return true;
    if (file.digest !== digest(join(dir, name))) throw new Error(`Le brouillon contient un autre fichier : ${name}.`);
    return false;
  });
  if (entry && !entry.draft && missing.length) throw new Error('Release publique incomplète.');
  upload(tag, dir, missing);
}

function workflow(file, ...inputs) {
  const url = gh('workflow', 'run', file, '--ref', 'main', ...inputs);
  console.log(url);
  const id = url.match(/\/actions\/runs\/(\d+)/)?.[1];
  if (!id) throw new Error('Lancement demandé. Vérifie le suivi dans Actions avant toute relance.');
  execFileSync('gh', ['run', 'watch', id, '--repo', repo, '--exit-status'], { stdio: 'inherit' });
  return id;
}

function videoSources(plan) {
  if (process.env.STUDIO_VIDEO) return resolve(process.env.STUDIO_VIDEO);
  const id = workflow('desktop.yml', '-f', 'video_seule=true', '-f', `revision=${plan.sha}`, '-f', `version_attendue=${plan.version}`);
  const dir = resolve('.output/video');
  gh('run', 'download', id, '--pattern', 'video-*', '--dir', dir);
  for (const target of CIBLES) renameSync(join(dir, `video-${target}`), join(dir, target));
  return dir;
}

function build(plan, output) {
  execFileSync('bash', ['desktop/outils/sources-electron.sh', 'lecture'], {
    stdio: 'inherit',
    env: { ...process.env, COPYFILE_DISABLE: '1' },
  });
  const source = sourceName('.');
  copyFileSync(join('lecture', source), join(output, source));
  const tools = release(plan.toolsTag);
  const known = tools && !tools.draft;
  const native = toolName(plan.id, 'darwin-arm64');
  if (known) {
    signed(tools, 'outils', plan.id);
    gh('release', 'download', plan.toolsTag, '-p', native, '-D', output, '--clobber');
    if (digest(join(output, native)) !== asset(tools, native).digest) throw new Error('Archive Mac altérée.');
  } else assemble(process.cwd(), output, plan.id, videoSources(plan));
  qualify(process.cwd(), output, plan.version);
  return proof(plan, (name) => (known && plan.tools.includes(name) ? asset(tools, name).digest : digest(join(output, name))));
}

function publish() {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('Lance la publication sur un Mac Apple Silicon.');
  const plan = candidate();
  const output = join(homedir(), 'Library', 'Caches', 'studio-release', plan.sha);
  mkdirSync(output, { recursive: true });
  // En cas d’échec Windows, reprendre uniquement les octets qualifiés pour ce commit précis.
  const receipt = join(output, 'empreinte');
  const expected = existsSync(receipt) ? readFileSync(receipt, 'utf8') : build(plan, output);
  writeFileSync(receipt, expected);
  const tools = release(plan.toolsTag);
  if (!tools || tools.draft) {
    draft(
      plan.toolsTag,
      plan.sha,
      `Outils IA ${plan.id}`,
      'FFmpeg et ffprobe 8.1.4, © les développeurs de FFmpeg, sous GPL v3 ou ultérieure, sans garantie. Les archives contiennent video/sources et video/licences. Le fichier sources-ffmpeg-montage-8.1.4.tar.gz fournit les sources seules.',
      output,
      plan.tools,
    );
  }
  draft(plan.appTag, plan.sha, `Studio local ${plan.version}`, plan.text, output, plan.mac);
  staged(plan, expected);
  workflow('publier.yml', '-f', `commit=${plan.sha}`, '-f', `empreinte=${expected}`);
  if (channelVersion() !== plan.version) throw new Error('Le canal ne confirme pas la publication.');
  console.log(`Studio local ${plan.version} publié.`);
  rmSync(output, { recursive: true, force: true });
}

if (import.meta.main) publish();
