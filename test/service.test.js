// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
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

const JOUR = 86400000;
const base = () => join(dossier, 'studio.sqlite');
const copies = () => readdirSync(join(dossier, 'secours')).filter((n) => /^projets-\d+\.sqlite$/.test(n));
const ecartees = () => readdirSync(join(dossier, 'secours')).filter((n) => n.startsWith('ecartee-'));
const film = (titre) => projets('valider', [['pkgs', 'a', JSON.stringify({ id: 'a', titre })]], 'save', []);
const lu = () => JSON.parse(projets('lire', 'pkgs', 'a').valeur).titre;
/** Abîme l'intérieur du fichier : SQLite l'ouvre encore sans erreur. */
function abimer() {
  service.fermer();
  const octets = readFileSync(base());
  octets.fill(0xab, 4096 * 2);
  writeFileSync(base(), octets);
  messages = [];
  ouvrir();
}

test('une seule copie par jour, cinq au plus : une base abîmée tard garde encore des copies d’avant', () => {
  const debut = Date.now();
  vi.setSystemTime(debut);
  film('v0');
  expect(copies()).toHaveLength(1);
  for (let jour = 1; jour <= 7; jour++) {
    vi.setSystemTime(debut + jour * JOUR);
    film('v' + jour);
    film('v' + jour + ' bis');
  }
  expect(copies()).toHaveLength(5);
  vi.setSystemTime(debut);
});

test('une base abîmée ne rouvre pas comme un studio vide et la copie rend les films', () => {
  // La copie du jour date de l'ouverture : la refaire avec le film.
  vi.setSystemTime(Date.now() + JOUR);
  film('Tino');
  abimer();
  // Répondre « faux » relancerait la copie des anciens projets d'avant la migration.
  expect(projets('active')).toMatchObject({ erreur: expect.stringMatching(/abîmé/) });
  expect(projets('secours').valeur).toBeGreaterThan(0);
  expect(projets('restaurer').erreur).toBeUndefined();
  expect(lu()).toBe('Tino');
  // L'original reste récupérable par quelqu'un qui s'y connaît.
  expect(ecartees()).toHaveLength(1);
  expect(existsSync(join(dossier, 'secours', ecartees()[0], 'studio.sqlite'))).toBe(true);
  expect(film('Suite').erreur).toBeUndefined();
});

test('une copie elle-même abîmée est passée au profit de la précédente', () => {
  vi.setSystemTime(Date.now() + JOUR);
  film('ancien');
  vi.setSystemTime(Date.now() + JOUR);
  film('récent');
  writeFileSync(join(dossier, 'secours', copies().sort().at(-1)), 'illisible');
  abimer();
  projets('restaurer');
  expect(lu()).toBe('ancien');
});

test('un fichier de projets disparu se restaure aussi', () => {
  vi.setSystemTime(Date.now() + JOUR);
  film('Tino');
  service.fermer();
  for (const suite of ['', '-wal', '-shm']) rmSync(base() + suite, { force: true });
  ouvrir();
  expect(projets('active').erreur).toMatch(/absente/);
  projets('restaurer');
  expect(lu()).toBe('Tino');
});

// Sans cette garde, un appel de trop remplacerait le travail du jour par la copie de la veille.
test('des projets qui s’ouvrent ne peuvent pas être remplacés par une copie', () => {
  film('Tino');
  expect(projets('secours').valeur).toBeNull();
  expect(projets('restaurer').erreur).toMatch(/s’ouvrent déjà/);
  expect(lu()).toBe('Tino');
});

test('une demande payante notée dans la copie n’est jamais renvoyée après restauration', () => {
  ajouter('a');
  vi.setSystemTime(Date.now() + JOUR);
  film('Tino');
  service.recevoir({ termine: messages.findLast((m) => m.travail).travail, resultat: 'prêt' });
  abimer();
  projets('restaurer');
  // Le moteur redemande l'état « preparation » : sans demande en mémoire, Generations la refuse et rien ne part.
  const reprise = messages.findLast((m) => m.travail).travail;
  expect(reprise.etat).toBe('preparation');
  service.recevoir({ termine: reprise });
  expect(relire('a').etat).toBe('echec');
});

test('des copies impossibles n’empêchent pas d’enregistrer un film', () => {
  rmSync(join(dossier, 'secours'), { recursive: true });
  writeFileSync(join(dossier, 'secours'), '');
  vi.setSystemTime(Date.now() + JOUR);
  expect(film('Tino').erreur).toBeUndefined();
  expect(lu()).toBe('Tino');
  expect(messages.some((m) => m.journal?.startsWith('Copie de secours impossible'))).toBe(true);
});

test('un autre écrivain après l’envoi ne bloque ni la relecture ni le résultat payé', () => {
  ajouter('a');
  service.recevoir({ termine: messages.at(-1).travail, resultat: 'ok' });
  const envoi = messages.at(-1).travail;
  const verrou = new DatabaseSync(base());
  try {
    verrou.exec('BEGIN IMMEDIATE');
    service.recevoir({ termine: envoi, resultat: 'reçu' });
    expect(relire('a')?.etat).toBe('envoi');
    expect(projets('active').valeur).toBe(true);
    expect(messages.find((m) => m.journal)?.journal).toMatch(/autre programme/);
  } finally {
    verrou.close();
  }
  vi.advanceTimersByTime(5000);
  expect(relire('a')).toMatchObject({ etat: 'reussite', resultat: 'reçu' });
  expect(travaux()).toEqual([
    ['a', 'preparation'],
    ['a', 'envoi'],
  ]);
}, 15000);

test('deux films ne peuvent pas revendiquer la même demande, même entre réservation et envoi', () => {
  const inscrire = () => demander({ action: { type: 'inscrire', id: 'partage', agent: 'codex', revision: 'acp:test' } });
  const creer = (k) =>
    projets(
      'valider',
      [
        ['pkgs', k, JSON.stringify({ id: k })],
        ['state', k, JSON.stringify({ jobs: { mini: { st: 'run', sent: 123, request: { id: 'partage' } } } })],
      ],
      'save',
      [],
    );
  creer('a');
  creer('b');
  expect(inscrire().erreur).toMatch(/scène active/);
  projets('supprimer', 'pkg:b');
  expect(inscrire().valeur.projet).toBe('a');
  const preparation = messages.at(-1).travail;
  creer('b');
  service.recevoir({ termine: preparation, resultat: 'prêt' });
  expect(relire('partage').etat).toBe('echec');
  expect(travaux()).toEqual([['partage', 'preparation']]);
});

test('deux images du même lot sortent ensemble, sans libérer une troisième place ni confondre les arrêts', () => {
  const jobs = Object.fromEntries(['a', 'b', 'c'].map((id, i) => ['img:' + (i + 1), { st: 'run', sent: 123, request: { id } }]));
  projets(
    'valider',
    [
      ['pkgs', 'film', JSON.stringify({ id: 'film' })],
      ['state', 'film', JSON.stringify({ jobs })],
    ],
    'save',
    [],
  );
  const inscrire = (id) => demander({ action: { type: 'inscrire', id, agent: 'codex', revision: 'acp:duo:' + id } });
  const finir = (id, resultat) => service.recevoir({ termine: messages.findLast((m) => m.travail?.id === id).travail, resultat });
  inscrire('a');
  finir('a', 'prêt');
  inscrire('b');
  expect(travaux().at(-1)).toEqual(['b', 'preparation']);
  finir('b', 'prêt');
  inscrire('c');
  expect(relire('c').etat).toBe('attente');
  demander({ action: { type: 'annuler', id: 'a' } });
  expect(messages.filter((m) => m.annuler)).toEqual([{ annuler: 'a' }]);
  expect(relire('b').etat).toBe('envoi');
  expect(relire('c').etat).toBe('preparation');
  finir('c', 'prêt');
  finir('c', 'image-c');
  finir('b', 'image-b');
  expect(relire('a').etat).toBe('annulation');
  expect(relire('c').resultat).toBe('image-c');
  expect(relire('b').resultat).toBe('image-b');
});

test('les deux résultats reçus sur un disque plein survivent ensemble sans renvoyer les consignes', () => {
  const jobs = { 'img:1': { st: 'run', sent: 123, request: { id: 'a' } }, 'img:2': { st: 'run', sent: 124, request: { id: 'b' } } };
  projets(
    'valider',
    [
      ['pkgs', 'film', JSON.stringify({ id: 'film' })],
      ['state', 'film', JSON.stringify({ jobs })],
    ],
    'save',
    [],
  );
  const envois = ['a', 'b'].map((id) => {
    demander({ action: { type: 'inscrire', id, agent: 'codex', revision: 'acp:duo:' + id } });
    service.recevoir({ termine: messages.at(-1).travail, resultat: 'prêt' });
    return messages.at(-1).travail;
  });
  dehors("CREATE TRIGGER refus BEFORE UPDATE ON tentatives BEGIN SELECT RAISE(ABORT,'disque'); END");
  for (const termine of envois) service.recevoir({ termine, resultat: termine.id });
  dehors('DROP TRIGGER refus');
  vi.advanceTimersByTime(5000);
  for (const id of ['a', 'b']) expect(relire(id)).toMatchObject({ etat: 'reussite', resultat: id });
  expect(travaux().filter(([, etat]) => etat === 'envoi')).toHaveLength(2);
});

test('la reprise exige la tentative courante du film encore en attente, même après redémarrage', () => {
  const id = 'a';
  const revision = 'acp:' + 'a'.repeat(64);
  const sauver = (job = {}) =>
    projets(
      'valider',
      [
        ['pkgs', 'film', JSON.stringify({ id: 'film' })],
        ['state', 'film', JSON.stringify({ jobs: { mini: { st: 'run', sent: 42, request: { id }, ...job } } })],
      ],
      'save',
      [],
    );
  sauver();
  demander({ action: { type: 'inscrire', id, agent: 'codex', revision } });
  service.recevoir({ termine: messages.at(-1).travail, resultat: 'prêt' });
  expect(projets('reprises').valeur).toEqual([]);
  service.fermer();
  ouvrir();
  const candidat = { id, revision, projet: 'film', tache: 'mini' };
  expect(projets('reprises').valeur).toEqual([candidat]);
  service.recevoir({ termine: messages.findLast((m) => m.travail).travail, resultat: id });
  sauver({ st: 'err', pendingResult: true });
  expect(projets('reprises', 'film').valeur).toEqual([candidat]);
  expect(projets('reprises', 'autre').valeur).toEqual([]);
  for (const delta of [
    { request: { id: 'b' } },
    { request: { id, sansReprise: true } },
    { request: { id, illustration: true } },
    { at: 1 },
    { collectionFailed: true },
    { pendingResult: false },
    { st: 'done' },
  ]) {
    sauver({ st: 'err', pendingResult: true, ...delta });
    expect(projets('reprises').valeur).toEqual([]);
  }
  sauver();
  dehors('UPDATE tentatives SET courante=0');
  expect(projets('reprises').valeur).toEqual([]);
});
