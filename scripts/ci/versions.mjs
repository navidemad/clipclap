import { isDeepStrictEqual } from 'node:util';

export const releaseBranch = 'codex/release-studio';
export const manifest = 'desktop/package.json';
export const changelog = 'CHANGELOG.md';
export const lockfile = 'bun.lock';

// La CI, la reprise d’une PR et la publication comparent les mêmes fichiers Git.
export function versionDiff(git, base, head) {
  const read = (ref, path) => git('show', `${ref}:${path}`);
  const files = git('diff', '--name-only', '--no-renames', '-z', base, head).split('\0').filter(Boolean);
  const root = JSON.parse(read(head, 'package.json'));
  const checkLock = root.workspaces && files.includes(changelog);
  return {
    files,
    root,
    before: JSON.parse(read(base, manifest)),
    after: JSON.parse(read(head, manifest)),
    lockBefore: checkLock ? read(base, lockfile) : undefined,
    lockAfter: checkLock ? read(head, lockfile) : undefined,
  };
}

export function needsFullSuite(files) {
  return files.some(
    (path) => path === changelog || path === '.tool-versions' || path === '.github/workflows/ci.yml' || path.startsWith('scripts/ci/'),
  );
}

// Ce que seule l’app construite et installée peut vérifier : paquet, ressources, mise à jour, outils, liaison compilée
// et code qui change de chemin une fois empaqueté. Le reste, libellés compris, est couvert par `bun run ci`.
const packaged = [
  /^bun\.lock$/,
  /^scripts\/(acp|release)\//,
  /^desktop\/(package\.json|construire\.ts|cache-aot\.ts|publier\.ts)$/,
  /^desktop\/(ressources|outils)\//,
  /^desktop\/essai\/(mise-a-jour\.ts|archives\.mjs|simulation\/)/,
  /^desktop\/src\/(bureau|cles|donnees|fermeture|index-signe|installer|liaison|main|mise-a-jour|outils|outils-recette|ouvertures|preload|services|suivi-maj)\.ts$/,
  /^desktop\/src\/moteur\/(poids|processus|qwen|supervision)\.ts$/,
  /^test\/electron\/(pilote-paquet|verifier-aot)\.mjs$/,
];
export function needsMac(files) {
  return files.some((path) => packaged.some((pattern) => pattern.test(path)));
}

function parts(version) {
  if (typeof version !== 'string' || !/^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(version)) {
    throw new Error(`Version invalide « ${version} ».`);
  }
  return version.split('.').map(Number);
}

export function nextVersion(version, kind) {
  const [major, minor, patch] = parts(version);
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error('Choisis patch ou minor.');
}

// Le premier parent de la fusion doit être celui dont on a relu les changements.
export function releaseNotes(version, base, notes, previous = '') {
  parts(version);
  const marker = `## ${version}\n\n<!-- base ${base} canal `;
  const suffix = previous ? `\n\n${previous}` : '\n';
  if (!notes.startsWith(marker) || !notes.endsWith(suffix)) throw new Error('Changelog périmé. Relance la préparation.');
  const latest = notes.slice(marker.length, -suffix.length);
  const [channel, ...body] = latest.split(' -->\n\n');
  parts(channel);
  const text = body.join(' -->\n\n').trim();
  if (!text || /^## /m.test(text)) throw new Error('Complète les notes de cette version.');
  return { channel, text };
}

// Dans la CI des PR, branch désigne uniquement une branche du dépôt vers main.
// Sur un push, on vérifie aussi la forme de la livraison sans supposer le mode de fusion.
export function checkVersion({ branch, root = {}, before, after, files, base, notes, previous, lockBefore, lockAfter }) {
  if ('version' in root) throw new Error('Le package à la racine est privé. Retire sa version.');
  parts(after.version);
  const changed = before.version !== after.version || files.includes(changelog);
  if (branch !== releaseBranch && (branch !== undefined || !changed)) {
    if (changed) throw new Error('PR ordinaire : conserve la version de base et laisse CHANGELOG.md à la PR de release.');
    return;
  }
  // Les anciennes releases précèdent le workspace. Depuis, Bun recopie la version du bureau dans le verrou.
  if (root.workspaces) {
    const field = /("desktop":\s*\{\s*"name":\s*"[^"]+",\s*"version":\s*")([^"]+)"/;
    const expected = lockBefore?.replace(field, (match, prefix, version) =>
      version === before.version ? `${prefix}${after.version}"` : match,
    );
    if (!files.includes(lockfile) || expected === lockBefore || expected !== lockAfter)
      throw new Error('Dans bun.lock, seule la version du bureau doit suivre la release.');
  }
  if (
    files.length !== (root.workspaces ? 3 : 2) ||
    !files.includes(changelog) ||
    !files.includes(manifest) ||
    !isDeepStrictEqual({ ...before, version: after.version }, after) ||
    !['minor', 'patch'].some((kind) => nextVersion(before.version, kind) === after.version)
  )
    throw new Error('Une release modifie uniquement la version (patch ou minor) et CHANGELOG.md.');
  releaseNotes(after.version, base, notes, previous);
  return after.version;
}
