// Recette des outils IA livrés à part de l'app : Node, Claude Code, Codex et Grok Build, épinglés par
// scripts/acp/bun.lock. Ils pèsent environ 1 Go par système : l'app les télécharge une fois par empreinte,
// au lieu de les embarquer dans chaque mise à jour. Partagé par la CI (assembler.ts), la construction
// (construire.ts) et la coquille.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Monter ce numéro quand l'assemblage change sans que bun.lock change (décompression, fichiers retirés…). */
export const RECETTE = 3;
export const CIBLES = ['darwin-arm64', 'win32-x64'] as const;
export type Cible = (typeof CIBLES)[number];
export const OUTILS = ['node', 'claude', 'codex', 'grok', 'ffmpeg', 'ffprobe'] as const;
export type Outil = (typeof OUTILS)[number];

/** Identifie un jeu d'outils : même verrou et même recette donnent les mêmes octets. */
export function empreinteOutils(dossierAcp: string) {
  const hash = createHash('sha256');
  hash.update(JSON.stringify(CIBLES));
  // La compilation FFmpeg, ses sources et ses avis font partie de chaque lot livré.
  for (const f of ['construire.sh', 'sources.txt', 'NOTICE.txt', 'unicode.txt']) {
    hash.update(readFileSync(join(import.meta.dirname, '../outils/video', f)));
  }
  hash.update(`recette ${RECETTE}\n`);
  for (const f of ['package.json', 'bun.lock']) hash.update(readFileSync(join(dossierAcp, f)));
  return hash.digest('hex').slice(0, 16);
}

export function estCible(c: string): c is Cible {
  return (CIBLES as readonly string[]).includes(c);
}

/** Chemins relatifs (séparateur /) des exécutables dans le dossier assemblé. */
export function cheminsOutils(cible: Cible): Record<Outil, string> {
  const win = cible === 'win32-x64';
  const exe = win ? '.exe' : '';
  const arch = win ? 'x86_64' : 'aarch64';
  const systeme = win ? 'pc-windows-msvc' : 'apple-darwin';
  const paquetNode = win ? 'node-win-x64' : 'node-bin-darwin-arm64';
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
