// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Base } from '../desktop/src/moteur/base';
import { Bibliotheque } from '../desktop/src/moteur/bibliotheque';
import { File } from '../desktop/src/moteur/file';
import { BLOC } from '../desktop/src/moteur/originaux';

let dossier, base, b;
function ouvrir() {
  base = new Base(join(dossier, 'studio.sqlite'));
  b = new Bibliotheque(base, dossier);
}
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), 'studio-bibliotheque-'));
  ouvrir();
});
afterEach(() => {
  b.fichiers.annulerTout();
  base.sql.close();
  rmSync(dossier, { recursive: true, force: true });
});

const film = (id) => ['pkgs', id, JSON.stringify({ id, title: 'Même film' })];
const etat = ['state', 'a', JSON.stringify({ jobs: { scene: { request: { id: 'incertaine' } } } })];
const contenu = Buffer.alloc(BLOC + 129, 4);
const hash = (v) => createHash('sha256').update(v).digest();
const media = {
  id: hash(Buffer.concat([hash(contenu.subarray(0, BLOC)), hash(contenu.subarray(BLOC))])).toString('hex'),
  taille: contenu.length,
  type: 'video/mp4',
  nom: 'extrait.mp4',
  modifie: 12,
};
const lignes = [
  film('a'),
  film('ab'),
  etat,
  ['media', 'a:video:1', media],
  ['media', 'ab:video:1', media],
  // La musique d’un ancien film n’est plus lue. Elle doit quand même partir avec lui.
  ['media', 'a:music', media],
];
function copier() {
  const id = b.fichiers.ouvrir(media);
  b.fichiers.bloc(id, contenu.subarray(0, BLOC));
  b.fichiers.bloc(id, contenu.subarray(BLOC));
  b.fichiers.terminer(id);
}

test('interrompre avant ou après le renommage ne publie jamais un film incomplet et ne duplique pas les prises', () => {
  expect(b.preparer(lignes)).toEqual([media.id]);
  const cle = b.fichiers.ouvrir(media);
  b.fichiers.bloc(cle, contenu.subarray(0, BLOC));
  expect(() => b.valider(lignes, 'migration')).toThrow(/manquante/);
  b.fichiers.annulerTout();
  writeFileSync(join(dossier, 'originaux', cle + '.part'), contenu.subarray(0, BLOC));
  base.sql.close();
  ouvrir();
  expect(b.active()).toBe(false);
  expect(readdirSync(join(dossier, 'originaux'))).toEqual([]);
  copier();
  base.sql.close();
  ouvrir();
  expect(b.preparer(lignes)).toEqual([]);
  expect(() => b.valider([...lignes.slice(0, 4), ['media', 'autre', media], ...lignes.slice(5)], 'migration')).toThrow(/Inventaire/);
  expect(b.active()).toBe(false);
  b.valider(lignes, 'migration');
  base.sql.close();
  ouvrir();
  expect(b.active()).toBe(true);
  expect(() => b.valider(lignes, 'migration')).toThrow();
  expect(() => b.preparer(lignes)).toThrow();
  expect(b.lire('state', 'a')).toBe(etat[2]);
  expect(b.lire('media', 'a:video:1')).toEqual(media);
  expect(b.cles('pkgs')).toEqual(['a', 'ab']);
  expect(readFileSync(join(dossier, 'originaux', media.id)).equals(contenu)).toBe(true);
  b.supprimer('pkg:a');
  expect(b.cles('pkgs')).toEqual(['ab']);
  expect(b.cles('media')).toEqual(['ab:video:1']);
  expect(b.lire('state', 'a')).toBeUndefined();
});

test('la référence de la prise précédente et son état restent ensemble en cas de panne ou de restauration concurrente', () => {
  b.preparer(lignes);
  copier();
  b.valider(lignes, 'migration');
  const avant = b.instantane();
  expect(() =>
    b.valider(
      [
        ['state', 'a', 'null'],
        ['media', 'a:video:1', { ...media, id: '1'.repeat(64) }],
      ],
      'save',
      ['a:video:1'],
    ),
  ).toThrow();
  expect(() => b.valider([film('b')], 'restore')).toThrow(/déjà des données/);
  expect(b.instantane()).toEqual(avant);
});

test('manque de place, jeton périmé, mauvais contenu et chemin fourni par la page sont refusés avant la bascule', () => {
  expect(() => b.preparer([['media', 'x', { ...media, taille: Number.MAX_SAFE_INTEGER }]])).toThrow(/disque/);
  expect(() => b.fichiers.ouvrir({ ...media, id: '../projet' })).toThrow();
  const id = b.fichiers.ouvrir(media);
  b.fichiers.bloc(id, Buffer.alloc(BLOC));
  b.fichiers.bloc(id, contenu.subarray(BLOC));
  expect(() => b.fichiers.terminer(id)).toThrow(/incomplète/);
  expect(() => b.fichiers.bloc(id, Buffer.alloc(1))).toThrow();
  expect(b.active()).toBe(false);
  expect(readdirSync(join(dossier, 'originaux'))).toEqual([]);
  copier();
  writeFileSync(join(dossier, 'originaux', media.id), Buffer.alloc(media.taille));
  expect(() => b.preparer(lignes)).toThrow(/endommagé/);
});

test.skipIf(process.platform === 'win32')('un lien glissé à la place du temporaire ne reçoit pas les images privées', () => {
  const cle = b.fichiers.ouvrir(media);
  const chemin = join(dossier, 'originaux', cle + '.part');
  const autre = join(dossier, 'autre');
  writeFileSync(autre, 'intact');
  rmSync(chemin);
  symlinkSync(autre, chemin);
  expect(() => b.fichiers.bloc(cle, contenu.subarray(0, 20))).toThrow();
  expect(readFileSync(autre, 'utf8')).toBe('intact');
});
test('après bascule, une base disparue ne réimporte pas silencieusement les vieux projets', () => {
  b.preparer([]);
  b.valider([], 'migration');
  base.sql.close();
  rmSync(join(dossier, 'studio.sqlite'));
  expect(ouvrir).toThrow(/Base de projets absente/);
});

test('une transcription vide ou tardive ne remplace ni une correction ni la source d’un autre brouillon', () => {
  const cle = 'draft:a';
  const avant = JSON.stringify({ id: 'a', transcript: 'Texte valide', desc: 'Montagne' });
  const inventaire = [
    ['state', cle, avant],
    ['media', cle + ':video', media],
  ];
  b.preparer(inventaire);
  copier();
  b.valider(inventaire, 'migration');
  const resultat = { transcript: 'Bonjour', tsource: 'Whisper', id: 'autre' };
  expect(() => b.transcrire(cle, avant, media.id, { ...resultat, transcript: '  ' })).toThrow(/vide/);
  expect(() => b.transcrire(cle, avant, 'ancienne', resultat)).toThrow(/changé/);
  expect(b.lire('state', cle)).toEqual(avant);
  b.transcrire(cle, avant, media.id, resultat);
  expect(() => b.transcrire(cle, avant, media.id, { ...resultat, transcript: 'Trop tard' })).toThrow(/changé/);
  expect(JSON.parse(b.lire('state', cle))).toEqual({ id: 'a', transcript: 'Bonjour', tsource: 'Whisper', desc: 'Montagne' });
});

test('une sauvegarde identique ne réécrit pas le brouillon et une vraie correction reste durable', () => {
  b.preparer([etat]);
  b.valider([etat], 'migration');
  const total = () => base.sql.prepare('SELECT total_changes() AS n').get().n;
  const avant = total();
  b.valider([etat]);
  expect(total()).toBe(avant);
  b.valider([['state', 'a', '{}']]);
  expect(b.lire('state', 'a')).toBe('{}');
});

test('une ancienne référence illisible ne bloque ni la création de l’index ni les aperçus partagés', () => {
  b.preparer(lignes);
  copier();
  b.valider(lignes, 'migration');
  base.sql.exec("DROP INDEX IF EXISTS projets_media_id; INSERT INTO projets VALUES('media','0','{')");
  base.sql.close();
  ouvrir();
  expect(b.apercu(media.id)).toEqual(media);
  b.supprimer('pkg:a');
  expect(b.apercu(media.id)).toEqual(media);
  b.supprimer('pkg:ab');
  expect(b.apercu(media.id)).toBeUndefined();
});

test('la liste ne transporte ni images clés ni scénario et ne change qu’après validation', () => {
  b.preparer([]);
  b.valider([], 'migration');
  const scenario = ['pkgs', 'a', JSON.stringify({ id: 'a', title: 'Film', html: 'très long', scenes: [1] })];
  const source = ['state', 'draft:a', JSON.stringify({ id: 'a', frames: ['image volumineuse'], desc: 'Source' })];
  b.valider([scenario, source, etat]);
  const liste = b.catalogue();
  expect(liste.brouillons[0].desc).toBe('Source');
  expect(JSON.stringify(liste)).not.toMatch(/image volumineuse|très long|incertaine/);
  expect(() =>
    b.valider([
      ['state', '__name:pkg:a', '"Erreur"'],
      ['media', 'a:mini', media],
    ]),
  ).toThrow();
  expect(b.catalogue().films[0].title).toBe('Film');
  copier();
  b.valider([
    ['state', '__name:pkg:a', '"Autre"'],
    ['media', 'a:video:1', media],
  ]);
  expect(b.catalogue(['a'])).toMatchObject({ films: [{ title: 'Autre', videos: ['video:1'] }], brouillons: [] });
  b.valider([['state', 'a', JSON.stringify({ stale: { 'video:1': true } })]]);
  expect(b.catalogue().films[0].videos).toEqual([]);
  // La liste donne le coût de chaque film sans envoyer le détail de ses demandes.
  const bilan = { demandes: [{ sortie: 'video:1', reprise: false, moteur: 'wan', usd: 0.6 }] };
  b.valider([['state', 'a', JSON.stringify({ bilan })]]);
  expect(b.catalogue().films[0].cout).toMatch(/^0,60\s\$US au plus$/);
  expect(JSON.stringify(b.catalogue())).not.toContain('demandes');
  // « Mon TikTok » reconnaît le film derrière une vidéo avec sa description et sa durée. Une scène pas encore mesurée la fausserait.
  const publication = { description: 'Tino perd sa clé', hashtags: ['drama'] };
  b.valider([['state', 'a', JSON.stringify({ publication, clipSeconds: { 'video:1': 6.5 } })]]);
  expect(b.catalogue().films[0]).toMatchObject({ texte: 'Tino perd sa clé', duree: 6.5 });
  b.valider([['state', 'a', JSON.stringify({ clipSeconds: {} })]]);
  expect(b.catalogue().films[0].duree).toBeUndefined();
  b.supprimer('pkg:a');
  expect(b.catalogue(['a']).films).toEqual([]);
  expect(() => b.catalogue(['a:video'])).toThrow();
});

test('les médias en lot gardent la position des absents et refusent un original disparu avant le montage', () => {
  b.preparer(lignes);
  copier();
  b.valider(lignes, 'migration');
  expect(b.medias(['inconnue', 'a:video:1', 'ab:video:1'])).toEqual([undefined, media, media]);
  expect(() => b.medias([''])).toThrow();
  expect(() => b.medias(Array(501).fill('a:video:1'))).toThrow();
  rmSync(join(dossier, 'originaux', media.id));
  expect(() => b.medias(['a:video:1'])).toThrow(/manque/);
});

test('archiver une prise vérifie le film et la version avant tout retrait du même lot', () => {
  b.preparer(lignes);
  copier();
  b.valider(lignes, 'migration');
  const cle = 'a:take:00000000-0000-0000-0000-000000000000:video:1';
  const prise = { cle, id: media.id };
  const source = 'a:video:1';
  const archiver = (p) => b.valider([['state', 'a', '{}']], 'save', [source], [p]);
  expect(() => archiver({ ...prise, id: '0'.repeat(64) })).toThrow();
  expect(() => archiver({ ...prise, cle: 'a:mini' })).toThrow();
  expect(b.lire('state', 'a')).toBe(etat[2]);
  expect(b.lire('media', source)).toEqual(media);
  archiver(prise);
  expect(b.lire('media', source)).toBeUndefined();
  expect(b.lire('media', cle)).toEqual(media);
  expect(b.lire('media', 'ab:video:1')).toEqual(media);
});

test('la migration vérifie chaque fichier une fois par phase, hors verrou, même quand les films partagent les prises', () => {
  copier();
  const contient = b.fichiers.contient.bind(b.fichiers);
  let lectures = 0;
  b.fichiers.contient = (m, verifier) => {
    if (verifier) {
      expect(base.sql.isTransaction).toBe(false);
      lectures++;
    }
    return contient(m, verifier);
  };
  b.preparer(lignes);
  b.valider(lignes, 'migration');
  expect(lectures).toBe(2);
});

test('supprimer un projet conserve ses originaux : une copie de secours peut encore en dépendre', () => {
  b.preparer(lignes);
  copier();
  b.valider(lignes, 'migration');
  b.supprimer('pkg:a');
  b.supprimer('pkg:ab');
  expect(readFileSync(join(dossier, 'originaux', media.id)).equals(contenu)).toBe(true);
});

test('les vidéos Higgsfield d’un ancien film se retrouvent dans l’ordre des envois, sans celles d’un autre film ni de Grok', () => {
  new File(base);
  const ajouter = base.sql.prepare('INSERT INTO tentatives(id,projet,tache,revision,etat,courante) VALUES (?,?,?,?,?,?)');
  for (const t of [
    ['z', 'a', 'vid:1', 'magi:1', 'reussite', 0],
    ['b', 'a', 'vid:1', 'magi:2', 'reussite', 1],
    ['grok', 'a', 'vid:2', 'acp:3', 'reussite', 1],
    // Jamais acceptée par Higgsfield : elle n'a pas de coût.
    ['refus', 'a', 'vid:3', 'magi:4', 'echec', 1],
    ['autre', 'ab', 'vid:1', 'magi:5', 'reussite', 1],
  ])
    ajouter.run(...t);
  expect(b.videosHiggsfield('a').map((t) => [t.id, t.tache])).toEqual([
    ['z', 'vid:1'],
    ['b', 'vid:1'],
  ]);
});
