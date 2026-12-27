// @vitest-environment node
import { expect, test } from 'vitest';
import { choixDe, departDe, ecranDe, enTete, parcoursDe, precedent, stadeDe, suivant } from '../src/lib/creation';

const vide = {
  url: '',
  author: '',
  desc: '',
  duration: 0,
  transcript: '',
  tsource: '',
  frames: [],
  options: [],
  ctype: '',
  changes: '',
  turns: [],
};
const bible = { nom: 'Les Pressés', episode: 2 };

// Un brouillon d’une version précédente n’a pas d’écran : il doit s’ouvrir là où son travail se voit, jamais sur la page d’accueil.
test('un ancien brouillon s’ouvre où son travail se voit', () => {
  expect(ecranDe(vide)).toBe('depart');
  expect(ecranDe({ ...vide, idea: '' })).toBe('source');
  expect(ecranDe({ ...vide, transcript: 'Une clé' })).toBe('source');
  expect(ecranDe({ ...vide, transcript: 'Une clé', styleId: 'robots' })).toBe('demande');
  expect(ecranDe({ ...vide, transcript: 'Une clé', cible: 45 })).toBe('demande');
  expect(ecranDe({ ...vide, transcript: 'Une clé', turns: [{}] })).toBe('proposition');
});

test('un brouillon rouvert revient à l’écran quitté, sauf si cet écran n’a plus rien à montrer', () => {
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'duree' })).toBe('duree');
  // Demande interrompue avant la première réponse : la proposition serait vide, la demande est prête à repartir.
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'proposition' })).toBe('demande');
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'proposition' }, true)).toBe('proposition');
  // Une version plus récente a pu enregistrer un écran que celle-ci ne connaît pas.
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'inconnu' })).toBe('source');
  expect(ecranDe({ ...vide, turns: [{}], ecran: 'style' })).toBe('style');
});

test('un point de départ jamais retenu se déduit de ce que contient le brouillon', () => {
  expect(departDe({ ...vide, idea: 'Un match', depart: 'lien' })).toBe('idee');
  expect(departDe({ ...vide, url: 'https://www.tiktok.com/@a/video/1' })).toBe('lien');
  expect(departDe({ ...vide, frames: [{}] })).toBe('video');
  expect(departDe({ ...vide, transcript: 'Une clé' })).toBe('texte');
});

test('un épisode de série garde ses personnages : leur écran se saute, et rien ne ramène au point de départ', () => {
  expect(suivant('source', vide)).toBe('personnages');
  expect(suivant('source', { bible })).toBe('style');
  expect(precedent('style', { bible, turns: [] })).toBe('source');
  // L’écran reste accessible depuis la demande, et Continuer y repart dans l’ordre.
  expect(suivant('personnages', { bible })).toBe('style');
  expect(precedent('source', { bible, turns: [] })).toBeUndefined();
  expect(precedent('source', vide)).toBe('depart');
  expect(precedent('source', { turns: [{}] })).toBeUndefined();
  expect(suivant('demande', vide)).toBeUndefined();
  expect(parcoursDe(vide)).toEqual(['source', 'personnages', 'style', 'duree', 'demande']);
});

test('les écrans restent dans les deux premières étapes du bandeau, la proposition ouvre la suivante', () => {
  expect(['depart', 'source', 'personnages', 'style', 'duree', 'demande', 'proposition'].map(stadeDe)).toEqual([0, 0, 1, 1, 1, 1, 2]);
});

// Parti d’une idée ou d’un texte, une consigne qui parle de vidéo enverrait chercher un fichier que le créateur n’a pas.
test('la consigne de la source parle de ce que le créateur a apporté', () => {
  const s = { video: false, writer: 'Claude' };
  expect(enTete('source', { ...s, depart: 'idee' }).title).toBe('Décris ton idée');
  expect(JSON.stringify(enTete('source', { ...s, depart: 'idee' }))).not.toMatch(/source|vidéo|transcription/);
  expect(enTete('source', { ...s, depart: 'lien' }).title).toContain('lien');
  expect(enTete('source', { ...s, depart: 'lien', video: true }).title).toBe('Vérifie la source');
  expect(enTete('demande', { ...s, depart: 'lien' }).sub).toContain('avant ton clic');
});

test('la demande dit ce que l’app fera d’un choix laissé libre', () => {
  const valeurs = (d) => Object.fromEntries(choixDe({ ...vide, ...d }, 'Claude').map((c) => [c.nom, c.valeur]));
  expect(valeurs({ transcript: 'Une clé' })).toEqual({
    Source: 'Tes dialogues',
    Personnages: 'Fruits humanoïdes',
    Style: 'Ambiance automatique',
    Durée: 'Automatique · 70 à 80 s',
    Ton: 'Fidèle à la source',
  });
  const choisi = valeurs({ idea: 'Un match', ctype: 'parfum', options: ['twist', 'longue'], regie: { roles: [], ambiance: 'Suspense' } });
  expect(choisi).toMatchObject({
    Source: 'Ton idée',
    Personnages: 'parfum',
    Style: 'Suspense',
    Durée: 'Version longue · 90 à 110 s',
    Ton: 'Gros retournement final',
  });
});
