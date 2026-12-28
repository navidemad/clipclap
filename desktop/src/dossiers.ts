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

// Un seul dossier autorisé. Le chemin n'est ni fourni par la page ni inclus dans les sauvegardes.
export class Dossiers {
  private readonly stockage: Stockage;
  constructor(
    fichier: string,
    private readonly telechargements: () => string,
  ) {
    this.stockage = new Stockage(fichier);
  }
  private get choix() {
    return this.stockage.lire('sortie').sortie as Choix | undefined;
  }
  actuel() {
    const choix = this.choix;
    return choix ? { name: basename(choix.chemin) || 'Dossier choisi', id: choix.id } : null;
  }
  async autoriser(selection: string) {
    const chemin = realpathSync(selection);
    await this.stockage.ecrire({ sortie: { chemin, identite: identite(chemin), id: randomUUID() } });
    return this.actuel();
  }
  oublier() {
    return this.stockage.retirer('sortie');
  }
  chemin(id?: unknown) {
    if (id === undefined) return this.telechargements();
    const choix = this.choix;
    if (choix && choix.id === id) {
      try {
        if (realpathSync(choix.chemin) === choix.chemin && identite(choix.chemin) === choix.identite) return choix.chemin;
      } catch {}
    }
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
