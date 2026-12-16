import { isDeepStrictEqual } from 'node:util';

function parts(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error(`Version invalide « ${version} ». Utilise trois nombres, par exemple 0.11.4.`);
  }
  return version.split('.').map(Number);
}

export function compare(a, b) {
  const x = parts(a);
  const y = parts(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// WXT reprend les métadonnées de package.json. Les scripts de test peuvent changer seuls.
function buildInputs(pkg) {
  return [pkg.name, pkg.description, pkg.dependencies, pkg.scripts?.build, pkg.scripts?.zip];
}

export function checkVersion(base, current, files) {
  const change = compare(current.version, base.version);
  const extension =
    files.some((path) => path.startsWith('src/') || ['wxt.config.ts', 'svelte.config.js', 'tsconfig.json', 'bun.lock'].includes(path)) ||
    !isDeepStrictEqual(buildInputs(base), buildInputs(current));
  const acp = files.some((path) => /^scripts\/acp\/(?:[^/]+\.mjs|package\.json|bun\.lock)$/.test(path));
  if (change < 0 || (change === 0 && (extension || acp))) {
    throw new Error(`Augmente la version de package.json au-delà de ${base.version} pour publier ces changements.`);
  }
  return `v${current.version}`;
}
