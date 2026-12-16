import { DatabaseSync } from 'node:sqlite';

// Seul le processus du moteur ouvre cette base. Ne jamais suspendre une transaction.
export class Base {
  readonly sql: DatabaseSync;
  constructor(fichier: string) {
    this.sql = new DatabaseSync(fichier);
    this.sql.exec('PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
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
