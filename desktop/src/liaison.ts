// Liaison locale dans l'app : chaque port ouvert par la page lance `node hote.mjs` (scripts/acp) avec les outils
// installés, comme Chrome lançait l'hôte de messagerie native. Mêmes trames (taille sur 4 octets, puis JSON),
// mêmes messages d'erreur que Chrome, pour que src/lib/acp.ts ne change pas de contrat.
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import type { Outil } from './outils-recette.ts';

/** Une trame de l'hôte ne dépasse jamais cette taille (la vidéo arrive en fragments de 160 000 caractères). */
export const MAX_TRAME = 64 * 1024 * 1024;
export const ORIGINE_HOTE = 'studio://app/';

/** Messages de Chrome pour la messagerie native : acp.ts les traduit pour l'utilisateur. */
export const RUPTURES = {
  sortie: 'Native host has exited.',
  demarrage: 'Failed to start native messaging host.',
  illisible: 'Error when communicating with the native messaging host.',
} as const;

export function trame(message: unknown) {
  const corps = Buffer.from(JSON.stringify(message));
  if (corps.length > MAX_TRAME) throw new Error('Message trop volumineux');
  const taille = Buffer.alloc(4);
  taille.writeUInt32LE(corps.length);
  return Buffer.concat([taille, corps]);
}

/**
 * Découpe le flux de l'hôte en messages. Une lecture du tube peut contenir plusieurs trames, couper le préfixe
 * de taille ou un caractère UTF-8 : rien n'est décodé avant que la trame entière soit arrivée.
 */
export class Decodeur {
  private tampon: Buffer = Buffer.alloc(0);
  constructor(private max = MAX_TRAME) {}

  pousser(morceau: Buffer): unknown[] {
    this.tampon = this.tampon.length ? Buffer.concat([this.tampon, morceau]) : morceau;
    const messages: unknown[] = [];
    while (this.tampon.length >= 4) {
      const taille = this.tampon.readUInt32LE(0);
      if (taille > this.max) throw new Error('Trame trop grande');
      if (this.tampon.length < 4 + taille) break;
      messages.push(JSON.parse(this.tampon.toString('utf8', 4, 4 + taille)));
      this.tampon = this.tampon.subarray(4 + taille);
    }
    return messages;
  }

  /** Vrai si le flux s'est arrêté au milieu d'une trame. */
  get incomplet() {
    return this.tampon.length > 0;
  }
}

/** Les scripts de la liaison sont livrés avec l'app ; poc.mjs et lecture.mjs ne servent qu'aux essais manuels. */
const SCRIPTS = /^(?!poc\.mjs$|lecture\.mjs$)[a-z]+\.mjs$/;

/**
 * Prépare userData/liaison/<version>-<empreinte> : les scripts de cette version de l'app, un lien vers les
 * node_modules des outils et installation.json (origine autorisée, exécutables). Le dossier voisin
 * `recuperation` garde les médias déjà payés d'une version à l'autre.
 */
export function preparerLiaison(r: {
  source: string;
  outils: string;
  chemins: Record<Outil, string>;
  donnees: string;
  cle: string;
  /** Recopier même si rien n'a changé (développement : les scripts bougent sans changer de version). */
  toujours?: boolean;
}): string {
  const racine = join(r.donnees, 'liaison');
  const dossier = join(racine, r.cle);
  const config = {
    origin: ORIGINE_HOTE,
    claude: r.chemins.claude,
    codex: r.chemins.codex,
    grok: r.chemins.grok,
    // Lancée depuis le Finder, l'app n'a qu'un PATH minimal : le Node des outils passe devant.
    path: [dirname(r.chemins.node), process.env.PATH ?? ''].filter(Boolean).join(delimiter),
  };
  try {
    if (!r.toujours && JSON.stringify(JSON.parse(readFileSync(join(dossier, 'installation.json'), 'utf8'))) === JSON.stringify(config))
      return dossier;
  } catch {}
  mkdirSync(racine, { recursive: true });
  const temporaire = `${dossier}.${process.pid}.tmp`;
  rmSync(temporaire, { recursive: true, force: true });
  mkdirSync(temporaire);
  for (const nom of readdirSync(r.source)) if (SCRIPTS.test(nom)) cpSync(join(r.source, nom), join(temporaire, nom));
  if (!existsSync(join(temporaire, 'hote.mjs'))) throw new Error('Scripts de la liaison introuvables');
  // Sous Windows, une jonction ne demande aucun droit d'administrateur.
  symlinkSync(join(r.outils, 'node_modules'), join(temporaire, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  writeFileSync(join(temporaire, 'installation.json'), JSON.stringify(config), { mode: 0o600 });
  rmSync(dossier, { recursive: true, force: true });
  renameSync(temporaire, dossier);
  for (const nom of readdirSync(racine))
    if (nom !== r.cle && nom !== 'recuperation') rmSync(join(racine, nom), { recursive: true, force: true });
  return dossier;
}

export type Evenement = { message: unknown } | { fin: true; erreur?: string };

interface Ouvert {
  proc: ChildProcess;
  minuteur?: NodeJS.Timeout;
}

/** Arrête l'hôte et ses descendants : groupe de processus sous Mac, arbre de processus sous Windows. */
export function arreterArbre(proc: ChildProcess, signal: NodeJS.Signals = 'SIGTERM') {
  if (!proc.pid || proc.exitCode !== null || proc.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill.exe', ['/pid', String(proc.pid), '/t', '/f'], { windowsHide: true });
    return;
  }
  try {
    process.kill(-proc.pid, signal);
  } catch {
    proc.kill(signal);
  }
}

export class Liaisons {
  private ouverts = new Map<string, Ouvert>();

  /** `lancement` rend le programme Node et le dossier préparé, ou lève une erreur lisible (outils absents…). */
  constructor(
    private lancement: () => { node: string; dossier: string },
    private signaler: () => void = () => {},
  ) {}

  get nombre() {
    return this.ouverts.size;
  }

  ouvrir(id: string, emettre: (e: Evenement) => void) {
    if (!/^[0-9a-f-]{36}$/.test(id) || this.ouverts.has(id)) throw new Error('Port invalide');
    const { node, dossier } = this.lancement();
    // Ni ELECTRON_* ni NODE_OPTIONS : l'hôte doit tourner comme un Node ordinaire.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ELECTRON_|NODE_OPTIONS$)/.test(k)));
    const proc = spawn(node, [join(dossier, 'hote.mjs'), ORIGINE_HOTE], {
      cwd: dossier,
      env,
      // Son propre groupe sous Mac : fermer le port arrête l'hôte et ce qu'il a lancé.
      detached: process.platform !== 'win32',
      windowsHide: true,
      // Les erreurs des SDK peuvent contenir le prompt : la sortie d'erreur n'est ni lue ni journalisée.
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const ouvert: Ouvert = { proc };
    this.ouverts.set(id, ouvert);
    this.signaler();
    const decodeur = new Decodeur();
    let rupture: string | undefined;
    proc.stdout?.on('data', (morceau: Buffer) => {
      if (rupture) return;
      try {
        for (const message of decodeur.pousser(morceau)) emettre({ message });
      } catch {
        rupture = RUPTURES.illisible;
        arreterArbre(proc);
      }
    });
    let termine = false;
    const terminer = () => {
      if (termine) return;
      termine = true;
      clearTimeout(ouvert.minuteur);
      this.ouverts.delete(id);
      this.signaler();
      if (!rupture && decodeur.incomplet) rupture = RUPTURES.illisible;
      emettre({ fin: true, erreur: rupture ?? RUPTURES.sortie });
    };
    proc.stdin?.on('error', () => {});
    proc.on('error', () => {
      rupture ??= RUPTURES.demarrage;
      // Un programme introuvable n'émet pas toujours « close ».
      if (!proc.pid) terminer();
    });
    proc.on('close', terminer);
  }

  poster(id: string, message: unknown) {
    const ouvert = this.ouverts.get(id);
    if (!ouvert) throw new Error('Port fermé');
    ouvert.proc.stdin?.write(trame(message));
  }

  /** Fin de stdin : l'hôte annule son travail et arrête ses agents. Sinon, au bout de `delai`, on l'arrête. */
  fermer(id: string, delai = 5000) {
    const ouvert = this.ouverts.get(id);
    if (!ouvert || ouvert.minuteur) return;
    ouvert.proc.stdin?.end();
    ouvert.minuteur = setTimeout(() => {
      arreterArbre(ouvert.proc);
      ouvert.minuteur = setTimeout(() => arreterArbre(ouvert.proc, 'SIGKILL'), 3000);
    }, delai);
  }

  /** À la sortie de l'app : demande l'arrêt de chaque hôte, puis force ceux qui restent au bout de `delai`. */
  async toutArreter(delai = 3000) {
    const fini = () => this.ouverts.size === 0;
    const attendre = async (ms: number) => {
      const fin = Date.now() + ms;
      while (!fini() && Date.now() < fin) await new Promise((r) => setTimeout(r, 50));
    };
    for (const ouvert of this.ouverts.values()) {
      clearTimeout(ouvert.minuteur);
      ouvert.minuteur = undefined;
      arreterArbre(ouvert.proc);
    }
    await attendre(delai);
    for (const { proc } of this.ouverts.values()) arreterArbre(proc, 'SIGKILL');
    await attendre(2000);
  }
}
