// Outils IA de la liaison (Claude Code, Codex, Grok Build) : téléchargés une fois par empreinte depuis
// la release `outils-<empreinte>` du dépôt, vérifiés comme la coquille (index signé, taille, SHA-256),
// puis extraits dans userData/outils/<empreinte>. Une installation interrompue ne laisse qu'un dossier temporaire.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs';
import { isAbsolute, join, normalize, sep } from 'node:path';
import { verifierIndex } from './index-signe.ts';
import { recuperer } from './mise-a-jour.ts';
import { type Manifeste, OUTILS, type Outil } from './outils-recette.ts';

export type EtatOutils =
  { etat: 'absents' } | { etat: 'installation'; progression: number } | { etat: 'prets' } | { etat: 'erreur'; message: string };

export interface ReglagesOutils {
  depot: string;
  cles: Record<string, string>;
  empreinte: string;
  cible: string;
  /** Dossier de données de l'app (userData). */
  donnees: string;
  /** Développement et tests : dossier d'outils déjà assemblé, utilisé tel quel. */
  surcharge?: string;
  fetch?: typeof fetch;
  journal?: (message: string) => void;
  /** Programme tar du système : bsdtar sous Mac et sous Windows 10 et suivants. */
  tar?: string;
}

export const urlOutils = (depot: string, empreinte: string, nom: string) => `${depot}/releases/download/outils-${empreinte}/${nom}`;

export const tarSysteme = () =>
  process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar';

/**
 * Relit le manifeste d'un dossier d'outils et rend les chemins absolus des exécutables.
 * Refuse un manifeste d'une autre empreinte ou d'une autre plateforme, et tout chemin qui sortirait du dossier.
 */
export function lireManifeste(dossier: string, attendu?: { empreinte: string; cible: string }): Record<Outil, string> {
  const m = JSON.parse(readFileSync(join(dossier, 'outils.json'), 'utf8')) as Partial<Manifeste>;
  if (m?.format !== 1 || !m.chemins || typeof m.chemins !== 'object') throw new Error('Manifeste des outils invalide');
  if (attendu && (m.empreinte !== attendu.empreinte || m.cible !== attendu.cible)) throw new Error('Outils d’une autre version');
  const racine = realpathSync(dossier);
  const chemins = {} as Record<Outil, string>;
  for (const outil of OUTILS) {
    const relatif = m.chemins[outil];
    if (typeof relatif !== 'string' || !relatif || isAbsolute(relatif) || normalize(relatif).split(/[\\/]/).includes('..'))
      throw new Error(`Chemin invalide pour ${outil}`);
    const chemin = realpathSync(join(racine, relatif));
    if (!chemin.startsWith(racine + sep) || !statSync(chemin).isFile()) throw new Error(`${outil} absent des outils`);
    chemins[outil] = chemin;
  }
  return chemins;
}

function extraire(tar: string, archive: string, destination: string) {
  return new Promise<void>((ok, non) => {
    // bsdtar refuse par défaut les chemins absolus et « .. » ; l'archive est en plus signée et vérifiée.
    const p = spawn(tar, ['-xzf', archive, '-C', destination], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
    let erreur = '';
    p.stderr.on('data', (d) => {
      erreur = (erreur + d).slice(-500);
    });
    p.on('error', non);
    p.on('close', (code) => (code === 0 ? ok() : non(new Error(`Extraction des outils impossible (${code}) ${erreur}`.trim()))));
  });
}

export class Outils {
  etat: EtatOutils = { etat: 'absents' };
  private enCours: Promise<Record<Outil, string>> | null = null;
  private ecouteurs = new Set<(etat: EtatOutils) => void>();

  constructor(private r: ReglagesOutils) {}

  get dossier() {
    return this.r.surcharge ?? join(this.r.donnees, 'outils', this.r.empreinte);
  }

  ecouter(f: (etat: EtatOutils) => void) {
    this.ecouteurs.add(f);
    return () => this.ecouteurs.delete(f);
  }

  private changer(etat: EtatOutils) {
    this.etat = etat;
    for (const f of this.ecouteurs) f(etat);
  }

  /** Chemins des exécutables si les outils de cette empreinte sont installés et intacts, sinon null. */
  prets(): Record<Outil, string> | null {
    try {
      const chemins = lireManifeste(this.dossier, this.r.surcharge ? undefined : { empreinte: this.r.empreinte, cible: this.r.cible });
      if (this.etat.etat !== 'prets') this.changer({ etat: 'prets' });
      return chemins;
    } catch {
      return null;
    }
  }

  /** Installe les outils s'ils manquent. Un seul téléchargement à la fois, même si plusieurs demandes arrivent. */
  installer(signal?: AbortSignal): Promise<Record<Outil, string>> {
    const deja = this.prets();
    if (deja) return Promise.resolve(deja);
    if (this.r.surcharge) {
      const message = `Outils introuvables dans ${this.r.surcharge}`;
      this.changer({ etat: 'erreur', message });
      return Promise.reject(new Error(message));
    }
    this.enCours ??= this.telecharger(signal).finally(() => {
      this.enCours = null;
    });
    return this.enCours;
  }

  private async telecharger(signal?: AbortSignal) {
    const { depot, cles, empreinte, cible, donnees } = this.r;
    const f = this.r.fetch ?? fetch;
    this.changer({ etat: 'installation', progression: 0 });
    const racine = join(donnees, 'outils');
    const temporaire = join(racine, `.${empreinte}-${randomUUID().slice(0, 8)}`);
    try {
      const reponse = await f(urlOutils(depot, empreinte, 'outils.json'), { redirect: 'follow', signal, cache: 'no-store' });
      if (!reponse.ok) throw new Error(`Outils indisponibles sur le dépôt (HTTP ${reponse.status})`);
      const corps = verifierIndex(await reponse.text(), cles, 'outils');
      if (corps.version !== empreinte) throw new Error('Index d’outils d’une autre version');
      const fichier = corps.fichiers[cible];
      if (!fichier) throw new Error(`Aucun outil publié pour ${cible}`);
      const archives = join(donnees, 'mises-a-jour', 'outils');
      const archive = await recuperer(
        urlOutils(depot, empreinte, fichier.nom),
        fichier,
        archives,
        f,
        signal,
        (recu) => {
          // Un avis par point de pourcentage, pas un par bloc reçu.
          const progression = Math.min(99, Math.floor((recu / fichier.taille) * 100));
          if (this.etat.etat !== 'installation' || this.etat.progression !== progression)
            this.changer({ etat: 'installation', progression });
        },
        true,
      );
      mkdirSync(temporaire, { recursive: true });
      await extraire(this.r.tar ?? tarSysteme(), archive, temporaire);
      lireManifeste(temporaire, { empreinte, cible });
      rmSync(this.dossier, { recursive: true, force: true });
      renameSync(temporaire, this.dossier);
      // Archive, anciennes empreintes et restes d'installations interrompues : seuls les outils actifs restent.
      rmSync(archives, { recursive: true, force: true });
      for (const nom of readdirSync(racine)) if (nom !== empreinte) rmSync(join(racine, nom), { recursive: true, force: true });
      this.r.journal?.(`Outils ${empreinte} installés`);
      const chemins = lireManifeste(this.dossier, { empreinte, cible });
      this.changer({ etat: 'prets' });
      return chemins;
    } catch (e) {
      if (existsSync(temporaire)) rmSync(temporaire, { recursive: true, force: true });
      const message = e instanceof Error ? e.message : String(e);
      this.changer({ etat: 'erreur', message });
      throw e;
    }
  }
}
