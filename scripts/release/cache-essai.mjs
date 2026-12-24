import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { empreinteOutils } from '../../desktop/src/outils-recette.ts';
import { digest } from './publication.mjs';
import { assembleTarget, sourceName, toolName } from './qualifier.mjs';
import { compileMac } from './video-mac.mjs';

// Le verrou ACP peut changer sans imposer une recompilation de FFmpeg. Ces clés ne servent jamais à la publication.
export function cacheKeys(dir, target, bun) {
  const key = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  const hash = (file) => digest(join(dir, file));
  const compiler = target === 'win32-x64' ? '.github/workflows/desktop.yml' : 'scripts/release/video-mac.mjs';
  const video = ['construire.sh', 'sources.txt', 'NOTICE.txt', 'unicode.txt'].map((name) => hash(`desktop/outils/video/${name}`));
  const ffmpeg = `ffmpeg-${target}-${key(hash(compiler), ...video)}`;
  const inputs = [
    'desktop/src/outils-recette.ts',
    'desktop/outils/assembler.ts',
    'desktop/outils/video.ts',
    'scripts/acp/package.json',
    'scripts/acp/bun.lock',
  ];
  return { ffmpeg, tools: `outils-${target}-${key(ffmpeg, bun, ...inputs.map(hash))}` };
}

// Publier d'un coup le fichier et sa somme, même quand deux worktrees préparent la même recette.
export function cachedFile(root, key, file, build) {
  const entry = join(root, key);
  const archive = join(entry, 'archive');
  const sum = join(entry, 'sha256');
  if (existsSync(entry)) {
    if (existsSync(archive) && existsSync(sum)) {
      copyFileSync(archive, file);
      if (digest(file) === readFileSync(sum, 'utf8')) {
        console.log(`Cache réutilisé — ${key}`);
        return;
      }
      rmSync(file);
    }
    console.warn(`Cache incomplet ou altéré — ${key}`);
    rmSync(entry, { recursive: true, force: true });
  }
  build();
  mkdirSync(root, { recursive: true });
  const temp = mkdtempSync(join(root, 'préparation-'));
  try {
    copyFileSync(file, join(temp, 'archive'));
    writeFileSync(join(temp, 'sha256'), digest(file));
    try {
      renameSync(temp, entry);
    } catch (error) {
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  console.log(`Cache préparé — ${key}`);
}

const macCache = () => join(homedir(), 'Library/Caches/studio-ci');

/** Clé des sources de lecture : le script fixe les révisions et les contrôles, FFmpeg.txt est copié dans l’archive. */
export function sourcesKey(dir) {
  const inputs = ['desktop/outils/sources-electron.sh', 'desktop/outils/FFmpeg.txt'].map((name) => digest(join(dir, name)));
  return `sources-electron-${createHash('sha256')
    .update(JSON.stringify([sourceName(dir), ...inputs]))
    .digest('hex')}`;
}

/** Réunit les sources de lecture sans retélécharger une archive déjà contrôlée. La publication appelle toujours le script. */
export function prepareMacSources(dir, output, root = macCache()) {
  mkdirSync(output, { recursive: true });
  const name = sourceName(dir);
  cachedFile(root, sourcesKey(dir), join(output, name), () => {
    const work = join(output, 'sources');
    execFileSync('bash', ['desktop/outils/sources-electron.sh', work], {
      cwd: dir,
      stdio: 'inherit',
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    });
    renameSync(join(work, name), join(output, name));
    rmSync(work, { recursive: true, force: true });
  });
}

/** FFmpeg et ffprobe de la recette, compilés une fois par Mac. Rend le dossier qui contient `darwin-arm64`. */
export function prepareMacVideo(dir, output, root = macCache()) {
  if (process.env.STUDIO_VIDEO) return resolve(process.env.STUDIO_VIDEO);
  const target = 'darwin-arm64';
  const video = join(output, 'video');
  const archive = join(output, 'ffmpeg.tar');
  mkdirSync(video, { recursive: true });
  cachedFile(root, cacheKeys(dir, target).ffmpeg, archive, () => {
    compileMac(dir, video);
    execFileSync('tar', ['cf', archive, '-C', video, target], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  });
  if (!existsSync(join(video, target))) execFileSync('tar', ['xf', archive, '-C', video]);
  return video;
}

export function prepareMacTools(dir, output) {
  const target = 'darwin-arm64';
  const id = empreinteOutils(join(dir, 'scripts/acp'));
  if (process.env.STUDIO_VIDEO) return assembleTarget(dir, output, id, resolve(process.env.STUDIO_VIDEO), target);
  const root = macCache();
  const keys = cacheKeys(dir, target, Bun.version);
  cachedFile(root, keys.tools, join(output, toolName(id, target)), () => {
    const video = prepareMacVideo(dir, output, root);
    assembleTarget(dir, output, id, video, target);
  });
}

if (import.meta.main) {
  const { ffmpeg, tools } = cacheKeys('.', 'win32-x64', Bun.version);
  console.log(`ffmpeg=${ffmpeg}\ntools=${tools}`);
}
