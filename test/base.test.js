// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Base } from '../desktop/src/moteur/base';

let dossier, fichier;
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), 'studio-base-'));
  fichier = join(dossier, 'studio.sqlite');
});
afterEach(() => rmSync(dossier, { recursive: true, force: true, maxRetries: 5 }));

// Le 27 décembre 2026, un script qui lisait la base a fait échouer l’écriture d’une image terminée :
// le moteur s’est arrêté, puis chaque relance aussi, et les projets paraissaient perdus.
test('un autre programme qui lit la base n’empêche pas d’enregistrer une image payée', () => {
  const base = new Base(fichier);
  base.sql.exec('CREATE TABLE t(v INTEGER) STRICT; INSERT INTO t VALUES (1),(2)');
  const lecteur = new DatabaseSync(fichier, { readOnly: true });
  try {
    const lecture = lecteur.prepare('SELECT v FROM t').iterate();
    lecture.next();
    base.transaction(() => base.sql.exec('INSERT INTO t VALUES (3)'));
    expect(base.sql.prepare('SELECT count(*) AS n FROM t').get().n).toBe(3);
    lecture.return();
  } finally {
    lecteur.close();
    base.sql.close();
  }
});

// Les profils existants gardent l’ancien journal jusqu’à leur première ouverture : elle peut tomber pendant une lecture.
test('ouvrir un ancien profil attend la fin d’une lecture au lieu d’arrêter le moteur', async () => {
  const ancien = new DatabaseSync(fichier);
  ancien.exec('PRAGMA journal_mode=DELETE; CREATE TABLE t(v INTEGER) STRICT; INSERT INTO t VALUES (1),(2)');
  ancien.close();
  const lecteur = new Worker(
    `const { DatabaseSync } = require('node:sqlite');
     const { parentPort, workerData } = require('node:worker_threads');
     const db = new DatabaseSync(workerData, { readOnly: true });
     const lecture = db.prepare('SELECT v FROM t').iterate();
     lecture.next();
     parentPort.postMessage('lit');
     setTimeout(() => { lecture.return(); db.close(); }, 500);`,
    { eval: true, workerData: fichier },
  );
  const fin = new Promise((ok) => lecteur.once('exit', ok));
  await new Promise((ok, non) => lecteur.once('message', ok).once('error', non));
  const base = new Base(fichier);
  try {
    base.transaction(() => base.sql.exec('INSERT INTO t VALUES (3)'));
    expect(base.sql.prepare('SELECT count(*) AS n FROM t').get().n).toBe(3);
  } finally {
    base.sql.close();
    await fin;
  }
});
