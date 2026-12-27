import { DatabaseSync } from 'node:sqlite';

// Seul le processus du moteur ouvre cette base. Ne jamais suspendre une transaction.
export class Base {
  readonly sql: DatabaseSync;
  constructor(fichier: string) {
    // Un autre programme peut lire la base pendant que l'app écrit. Le mode WAL évite qu'une lecture bloque une écriture,
    // et l'attente couvre un verrou bref, dont le passage d'un ancien profil en WAL.
    this.sql = new DatabaseSync(fichier, { timeout: 5000 });
    this.sql.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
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
