import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ABIMEE, type Base } from './base.ts';

const GARDEES = 5;
const JOUR = 86400000;
const NOM = /^projets-(\d{13})\.sqlite$/;

function synchroniser(fichier: string) {
  const fd = openSync(fichier, 'r+');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** Une copie qui s'ouvre, dont la structure est intacte et qui contient bien des projets migrés. */
function saine(fichier: string) {
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(fichier, { readOnly: true });
    return db.prepare('PRAGMA quick_check(1)').get()?.quick_check === 'ok' && !!db.prepare('SELECT id FROM profil').get();
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

/** SQLite ouvre une base abîmée sans rien dire : sans ce contrôle, l'erreur tombe au milieu d'un film. */
export function controler(base: Base) {
  if (base.sql.prepare('PRAGMA quick_check(1)').get()?.quick_check !== 'ok') throw new Error(ABIMEE);
}

// Copies de studio.sqlite seulement : textes, réglages des films et liens vers les médias. Les images et les vidéos
// restent dans originaux/, que rien n'efface : une ancienne copie les retrouve.
export class Secours {
  private donnees: string;
  private dossier: string;
  private derniere?: number;
  constructor(donnees: string) {
    this.donnees = donnees;
    this.dossier = join(donnees, 'secours');
  }

  /** Dates des copies, de la plus récente à la plus ancienne. */
  private dates() {
    if (!existsSync(this.dossier)) return [];
    return readdirSync(this.dossier)
      .flatMap((nom) => NOM.exec(nom)?.[1] ?? [])
      .map(Number)
      .sort((a, b) => b - a);
  }
  private chemin = (date: number) => join(this.dossier, `projets-${date}.sqlite`);

  /** Une copie par jour d'utilisation. À appeler sur une base saine, hors transaction. */
  tenir(base: Base, maintenant = Date.now()) {
    this.derniere ??= this.dates()[0] ?? 0;
    // Une horloge reculée ne doit pas arrêter les copies jusqu'à la date déjà passée.
    if (Math.abs(maintenant - this.derniere) < JOUR) return;
    // Un essai par jour, réussi ou non : un disque plein ne doit pas ralentir chaque enregistrement.
    this.derniere = maintenant;
    controler(base);
    mkdirSync(this.dossier, { recursive: true });
    const temporaire = join(this.dossier, 'projets.part');
    rmSync(temporaire, { force: true });
    try {
      base.sql.prepare('VACUUM INTO ?').run(temporaire);
      synchroniser(temporaire);
      renameSync(temporaire, this.chemin(maintenant));
    } finally {
      rmSync(temporaire, { force: true });
    }
    for (const date of this.dates().slice(GARDEES)) rmSync(this.chemin(date), { force: true });
  }

  /** Date de la copie la plus récente qui s'ouvre vraiment. */
  disponible() {
    return this.dates().find((date) => saine(this.chemin(date))) ?? null;
  }

  /** Remplace la base fermée par la copie. L'ancienne est mise de côté, jamais supprimée. */
  restaurer() {
    const date = this.disponible();
    if (date === null) throw new Error('Aucune copie de secours utilisable. Restaure ta sauvegarde dans un profil vide.');
    const base = join(this.donnees, 'studio.sqlite');
    const temporaire = base + '.part';
    // Copier d'abord : si le disque est plein, rien n'a encore bougé.
    try {
      copyFileSync(this.chemin(date), temporaire);
      synchroniser(temporaire);
      const ecart = join(this.dossier, `ecartee-${Date.now()}`);
      mkdirSync(ecart, { recursive: true });
      // Un ancien -wal laissé à côté de la copie y rejouerait des écritures qui ne sont pas les siennes.
      for (const suite of ['', '-wal', '-shm'])
        if (existsSync(base + suite)) renameSync(base + suite, join(ecart, 'studio.sqlite' + suite));
      renameSync(temporaire, base);
    } finally {
      rmSync(temporaire, { force: true });
    }
  }
}
