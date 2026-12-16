// Recette des outils IA livrés à part de l'app : Node, Claude Code, Codex et Grok Build, épinglés par
// scripts/acp/bun.lock. Ils pèsent environ 1 Go par système : l'app les télécharge une fois par empreinte,
// au lieu de les embarquer dans chaque mise à jour. Partagé par la CI (assembler.ts), la construction
// (construire.ts) et la coquille.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Monter ce numéro quand l'assemblage change sans que bun.lock change (décompression, fichiers retirés…). */
export const RECETTE = 2;
export const VIDEO = {
  version: '8.1.3-2',
  'darwin-arm64': ['macarm64-gpl.tar.xz', 'd898cc819e7c4e9219d6410ddbdaada0838f14bec6ff89e283639915394cb43f'],
  'darwin-x64': ['mac64-gpl.tar.xz', 'd394180f1155f84857544a48a99869f5741ccc50c5a1f73d2797429a2b326448'],
  'win32-x64': ['win64-clang-gpl.zip', 'b65dd5011a80b5abec08bd559489cf188217238c8e38b5bf553504c974f5694d'],
  sources: 'f8fefe98e57cb02b884bc67b843712071b7c652822b86786fd64da7e015e4078',
  licence: '8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903',
} as const;
export const CIBLES = ['darwin-arm64', 'darwin-x64', 'win32-x64'] as const;
export type Cible = (typeof CIBLES)[number];
export const OUTILS = ['node', 'claude', 'codex', 'grok', 'ffmpeg', 'ffprobe'] as const;
export type Outil = (typeof OUTILS)[number];

/** Identifie un jeu d'outils : même verrou et même recette donnent les mêmes octets. */
export function empreinteOutils(dossierAcp: string) {
  const hash = createHash('sha256');
  hash.update(JSON.stringify(VIDEO));
  hash.update(`recette ${RECETTE}\n`);
  for (const f of ['package.json', 'bun.lock']) hash.update(readFileSync(join(dossierAcp, f)));
  return hash.digest('hex').slice(0, 16);
}

export function estCible(c: string): c is Cible {
  return (CIBLES as readonly string[]).includes(c);
}

/** Chemins relatifs (séparateur /) des exécutables dans le dossier assemblé. */
export function cheminsOutils(cible: Cible): Record<Outil, string> {
  const [os, cpu] = cible.split('-');
  const win = os === 'win32';
  const exe = win ? '.exe' : '';
  const arch = cpu === 'arm64' ? 'aarch64' : 'x86_64';
  const systeme = win ? 'pc-windows-msvc' : 'apple-darwin';
  const paquetNode = cible === 'darwin-arm64' ? 'node-bin-darwin-arm64' : win ? `node-win-${cpu}` : `node-${os}-${cpu}`;
  return {
    node: `node_modules/${paquetNode}/bin/node${exe}`,
    claude: `node_modules/@anthropic-ai/claude-agent-sdk-${cible}/claude${exe}`,
    codex: `node_modules/@openai/codex-${cible}/vendor/${arch}-${systeme}/bin/codex${exe}`,
    // Décompressé à la racine par l'assemblage : le paquet npm ne livre que grok.br.
    grok: `grok${exe}`,
    ffmpeg: `video/ffmpeg${exe}`,
    ffprobe: `video/ffprobe${exe}`,
  };
}

/** Fichier écrit à la racine du dossier assemblé ; la coquille le relit avant de s'en servir. */
export interface Manifeste {
  format: 1;
  empreinte: string;
  cible: Cible;
  chemins: Record<Outil, string>;
}
