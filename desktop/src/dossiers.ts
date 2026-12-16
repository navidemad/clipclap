import { randomUUID } from 'node:crypto';
import { realpathSync, statSync } from 'node:fs';
import { basename } from 'node:path';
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
}
