import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function fichiers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entree) => {
    const path = join(dir, entree.name);
    return entree.isDirectory() ? fichiers(path) : [path];
  });
}

export function sourcesStudio(root: string) {
  return [
    ...fichiers(join(root, 'src')),
    ...readdirSync(root)
      .filter((n) => /^(?:.*\.html|\.env(?:\..*)?|(?:vite|svelte|postcss)\.config\..+|tsconfig.*\.json)$/.test(n))
      .map((n) => join(root, n)),
  ];
}

// Les entrées sont relues à chaque lancement. Le graphe du bureau vient de Bun,
// celui du Studio doit aussi repérer les nouveaux fichiers publics et les classes Tailwind.
export async function avecCache(
  root: string,
  nom: 'Vite' | 'Electron',
  sortie: string,
  sources: string[],
  contexte: unknown,
  construire: () => Promise<string[]>,
) {
  const dossier = join(root, '.output');
  const manifeste = join(dossier, nom + '-dev.json');
  const communs = ['package.json', 'bun.lock', 'desktop/cache-dev.ts'].map((n) => join(root, n));
  // Si une source est enregistrée pendant le build Vite, son nouvel état doit
  // provoquer un autre build au lancement suivant.
  const base = createHash('sha256');
  base.update(JSON.stringify([process.platform, process.arch, contexte]));
  function ajouter(hash: ReturnType<typeof createHash>, chemins: string[]) {
    for (const file of chemins.sort()) {
      hash.update(JSON.stringify(file));
      hash.update(createHash('sha256').update(readFileSync(file)).digest());
    }
  }
  ajouter(base, [...communs, ...sources]);
  const cle = base.digest();
  function empreinte(imports: string[]) {
    const hash = createHash('sha256').update(cle);
    ajouter(hash, [...imports, ...fichiers(sortie)]);
    return hash.digest('hex');
  }
  try {
    const { imports, sha256 } = JSON.parse(readFileSync(manifeste, 'utf8'));
    if (Array.isArray(imports) && sha256 === empreinte(imports)) {
      console.log(`Cache ${nom} du développement réutilisé`);
      return;
    }
  } catch {
    // Une sortie effacée ou un manifeste endommagé déclenche une reconstruction.
  }
  mkdirSync(dossier, { recursive: true });
  rmSync(manifeste, { force: true });
  const imports = await construire();
  writeFileSync(manifeste, JSON.stringify({ imports, sha256: empreinte(imports) }));
}
