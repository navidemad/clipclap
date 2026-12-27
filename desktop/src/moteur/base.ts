import { DatabaseSync } from 'node:sqlite';

export const ABIMEE = 'Le fichier de tes projets est abîmé.';
export const ABSENTE = 'Base de projets absente. Restaure ta sauvegarde dans un profil vide.';
const PLEIN = 13; // SQLITE_FULL
const OCCUPE = 5; // SQLITE_BUSY
const ILLISIBLE = [11, 26]; // SQLITE_CORRUPT, SQLITE_NOTADB

/** Ce que lit le créateur. Ne remonte ni chemin absolu ni extrait de contenu illisible. */
export function raison(e: unknown, defaut = 'Accès au projet impossible. Vérifie le disque et recharge ClipClap.') {
  if (!(e instanceof Error)) return defaut;
  const { code, errcode = 0 } = e as { code?: string; errcode?: number };
  // Les codes étendus de SQLite gardent le code principal dans l'octet de poids faible.
  const sqlite = errcode & 0xff;
  if (code === 'ENOSPC' || sqlite === PLEIN) return 'Espace disque insuffisant. Libère de la place puis réessaie.';
  if (sqlite === OCCUPE) return 'Un autre programme utilise tes projets. Ferme-le puis réessaie.';
  if (ILLISIBLE.includes(sqlite)) return ABIMEE;
  return code === undefined && e.constructor === Error ? e.message : defaut;
}

// Seul le processus du moteur ouvre cette base. Ne jamais suspendre une transaction.
export class Base {
  readonly sql: DatabaseSync;
  constructor(fichier: string) {
    // Un autre programme peut lire la base pendant que l'app écrit. Le mode WAL évite qu'une lecture bloque une écriture,
    // et l'attente couvre un verrou bref, dont le passage d'un ancien profil en WAL.
    this.sql = new DatabaseSync(fichier, { timeout: 5000 });
    // Sous Mac, « fsync » laisse les données dans le cache du disque : fullfsync les y fait écrire (4 ms par enregistrement).
    // Sans lui, une coupure de courant peut effacer la trace d'une demande payante. Sans effet sous Windows.
    try {
      this.sql.exec('PRAGMA fullfsync=ON; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
    } catch (e) {
      // Un fichier abîmé resté ouvert ne pourrait pas être mis de côté sous Windows.
      this.sql.close();
      throw e;
    }
  }

  transaction<T>(operation: () => T): T {
    this.sql.exec('BEGIN IMMEDIATE');
    try {
      const resultat = operation();
      this.sql.exec('COMMIT');
      return resultat;
    } catch (e) {
      if (this.sql.isTransaction) this.sql.exec('ROLLBACK');
      throw e;
    }
  }
}
