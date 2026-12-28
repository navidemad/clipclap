import { randomUUID } from 'node:crypto';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { dossierDuFilm, safe } from '../../src/lib/nomFichier.ts';
import { dans, segments } from './chemins.ts';
import { Stockage } from './stockage.ts';

interface Choix {
  id: string;
  chemin: string;
  identite: string;
}

function identite(chemin: string) {
  const stat = statSync(chemin, { bigint: true });
  if (!stat.isDirectory()) throw new Error('Dossier introuvable');
  return `${stat.dev}:${stat.ino}`;
}

const memeDossier = (a: Omit<Choix, 'id'>, b: Omit<Choix, 'id'>) => a.chemin === b.chemin && a.identite === b.identite;

function intact(choix: Choix) {
  try {
    return realpathSync(choix.chemin) === choix.chemin && identite(choix.chemin) === choix.identite;
  } catch {
    return false;
  }
}

// Un seul dossier où écrire. Les précédents restent lisibles, pour les films qui y sont déjà.
// Aucun chemin n'est fourni par la page ni inclus dans les sauvegardes.
export class Dossiers {
  private readonly stockage: Stockage;
  constructor(
    fichier: string,
    private readonly telechargements: () => string,
  ) {
    this.stockage = new Stockage(fichier);
  }
  private get choix() {
    return (this.stockage.lire('sortie').sortie ?? undefined) as Choix | undefined;
  }
  private get anciens() {
    return (this.stockage.lire('anciens').anciens ?? []) as Choix[];
  }
  actuel() {
    const choix = this.choix;
    return choix ? { name: basename(choix.chemin) || 'Dossier choisi', id: choix.id } : null;
  }
  async autoriser(selection: string) {
    const chemin = realpathSync(selection);
    const nouveau = { chemin, identite: identite(chemin) };
    await this.remplacer({ ...nouveau, id: this.connus.find((c) => memeDossier(c, nouveau))?.id ?? randomUUID() });
    return this.actuel();
  }
  oublier() {
    return this.remplacer(null);
  }
  /** Tous les dossiers choisis un jour, le dossier en cours d'abord. */
  private get connus() {
    const choix = this.choix;
    return choix ? [choix, ...this.anciens] : this.anciens;
  }
  // Une seule écriture : une coupure ne peut pas perdre l'ancien dossier.
  private remplacer(sortie: Choix | null) {
    return this.stockage.ecrire({ sortie, anciens: this.connus.filter((c) => !sortie || !memeDossier(c, sortie)) });
  }
  /** Dossiers où un film déjà écrit se lit encore. Un dossier déplacé ou remplacé n'en fait plus partie. */
  lisibles() {
    return [this.telechargements(), ...this.connus.filter(intact).map((c) => c.chemin)];
  }
  chemin(id?: unknown) {
    if (id === undefined) return this.telechargements();
    const choix = this.choix;
    if (choix && choix.id === id && intact(choix)) return choix.chemin;
    throw new Error('Dossier inaccessible. Choisis-le à nouveau dans Réglages.');
  }
  /** Destination en cours, pour l'ouvrir : le dossier choisi, sinon celui de ClipClap dans Téléchargements, ou Téléchargements tant qu'il n'existe pas. */
  courant(parent: string) {
    const choix = this.actuel();
    const racine = this.chemin(choix?.id);
    if (choix) return racine;
    const cible = join(racine, ...segments(safe(parent)));
    if (!existsSync(cible)) return racine;
    // Un lien déposé là ne doit pas faire ouvrir un autre endroit du disque, ni un fichier.
    return dans(realpathSync(racine), realpathSync(cible)) && statSync(cible).isDirectory() ? cible : racine;
  }
  /** Dossier d'un film dans la destination en cours, ou rien s'il n'est pas encore écrit. `parent` ne sert que dans Téléchargements. */
  film(id: string, titre: string, parent: string) {
    const choix = this.actuel();
    const racine = this.chemin(choix?.id);
    const relatif = dossierDuFilm(id, titre);
    const cible = join(racine, ...segments(choix ? relatif : `${safe(parent)}/${relatif}`));
    if (!existsSync(cible)) return;
    // Un lien déposé là ne doit pas faire ouvrir un autre endroit du disque, ni un fichier.
    if (!dans(realpathSync(racine), realpathSync(cible)) || !statSync(cible).isDirectory()) throw new Error('Dossier du film introuvable.');
    return cible;
  }
}
