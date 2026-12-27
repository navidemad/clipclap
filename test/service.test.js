// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Service } from '../desktop/src/moteur/service';

let dossier, service, messages, numero;
const ouvrir = () => {
  service = new Service(dossier, (m) => messages.push(m));
};
const demander = (ordre) => {
  service.recevoir({ numero: ++numero, ...ordre });
  return messages.find((m) => m.numero === numero);
};
const projets = (nom, ...args) => demander({ operation: { nom, args } });
const travaux = () => messages.filter((m) => m.travail).map(({ travail: t }) => [t.id, t.etat]);
/** Modifie la base comme le ferait le disque : hors du moteur. */
const dehors = (sql) => {
  const db = new DatabaseSync(join(dossier, 'studio.sqlite'));
  db.exec(sql);
  db.close();
};
const ajouter = (id) => demander({ action: { type: 'ajouter', demande: { id, projet: 'film', tache: 'mini', revision: 'v1' } } });
const relire = (id) => demander({ action: { type: 'relire', id } }).valeur;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  dossier = mkdtempSync(join(tmpdir(), 'studio-service-'));
  messages = [];
  numero = 0;
  ouvrir();
  projets('preparer', []);
  projets('valider', [], 'migration', []);
});
afterEach(() => {
  service.fermer();
  vi.useRealTimers();
  rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
});

// Une écriture refusée à cet instant arrêtait le moteur : l'image payée restait sans inscription et l'app semblait vide.
test('une image terminée pendant que le disque refuse d’écrire est inscrite dès qu’il accepte, sans nouvel envoi', () => {
  ajouter('a');
  service.recevoir({ termine: messages.at(-1).travail, resultat: 'prêt' });
  const envoi = messages.at(-1).travail;
  expect(envoi.etat).toBe('envoi');
  dehors("CREATE TRIGGER refus BEFORE UPDATE ON tentatives BEGIN SELECT RAISE(ABORT,'disque'); END");
  service.recevoir({ termine: envoi, resultat: 'a' });
  expect(relire('a').etat).toBe('envoi');
  // Le reste de l'app répond pendant l'attente, et la panne n'est écrite qu'une fois au journal.
  expect(projets('active').valeur).toBe(true);
  vi.advanceTimersByTime(20000);
  expect(messages.filter((m) => m.journal)).toHaveLength(1);

  dehors('DROP TRIGGER refus');
  vi.advanceTimersByTime(5000);
  expect(relire('a')).toMatchObject({ etat: 'reussite', resultat: 'a' });
  expect(travaux()).toEqual([
    ['a', 'preparation'],
    ['a', 'envoi'],
  ]);
});

test('une demande arrêtée pendant l’attente du disque n’est pas marquée réussie et laisse passer la suivante', () => {
  ajouter('a');
  service.recevoir({ termine: messages.at(-1).travail, resultat: 'prêt' });
  const envoi = messages.at(-1).travail;
  dehors("CREATE TRIGGER refus BEFORE UPDATE ON tentatives WHEN NEW.etat='reussite' BEGIN SELECT RAISE(ABORT,'disque'); END");
  service.recevoir({ termine: envoi, resultat: 'a' });
  demander({ action: { type: 'annuler', id: 'a' } });
  dehors('DROP TRIGGER refus');
  vi.advanceTimersByTime(5000);
  expect(relire('a').etat).toBe('annulation');
  demander({ action: { type: 'ajouter', demande: { id: 'b', projet: 'film', tache: 'mini', revision: 'v2' }, remplacer: 'a' } });
  expect(travaux().at(-1)).toEqual(['b', 'preparation']);
});

test('un disque plein se dit et l’enregistrement repart une fois la place libérée', () => {
  const texte = JSON.stringify('x'.repeat(200000));
  const { base } = service.ouvert;
  base.sql.exec('PRAGMA max_page_count=1');
  expect(projets('valider', [['state', 'draft:a', texte]], 'save', []).erreur).toMatch(/Libère de la place/);
  base.sql.exec('PRAGMA max_page_count=100000');
  expect(projets('valider', [['state', 'draft:a', texte]], 'save', []).erreur).toBeUndefined();
  expect(projets('lire', 'state', 'draft:a').valeur).toBe(texte);
});

// Ici, « active » ne doit surtout pas répondre faux : la page recopierait les anciens projets d'avant la migration.
test('un démarrage refusé donne sa raison, puis s’ouvre sans relancer l’app quand le problème disparaît', () => {
  service.fermer();
  dehors('PRAGMA user_version=9');
  messages = [];
  ouvrir();
  expect(projets('active')).toMatchObject({ erreur: 'Mets à jour ClipClap pour ouvrir ces projets.' });
  dehors('PRAGMA user_version=1');
  expect(projets('active')).toMatchObject({ valeur: true });
});

test('un Radar illisible ne ferme pas les projets', () => {
  service.fermer();
  writeFileSync(join(dossier, 'radar.sqlite'), 'illisible');
  ouvrir();
  expect(projets('active').valeur).toBe(true);
  expect(demander({ veille: { nom: 'suivies', args: [] } }).erreur).toMatch(/Radar indisponible/);
});
