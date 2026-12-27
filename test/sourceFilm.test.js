import { mount, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';

const base = vi.hoisted(() => ({ pkgs: {}, state: {}, media: {} }));
vi.mock('../src/lib/db', async (original) => ({
  ...(await original()),
  get: async (magasin, cle) => base[magasin][cle],
  keys: async (magasin) => Object.keys(base[magasin]),
}));

import SourceFilm from '../src/components/produce/SourceFilm.svelte';
import { brouillonDuFilm, FILM_SCRIPT, ficheScenario, paroles, presenterSource } from '../src/lib/sourceFilm';
import { fixture, parse } from './load';

const brouillon = (d) => ({
  id: 'd1',
  url: '',
  desc: '',
  author: '',
  duration: 0,
  transcript: '',
  tsource: '',
  frames: [],
  options: [],
  ...d,
});
const cues = [
  { start: 0, end: 2, text: 'Qui a pris ma robe ?' },
  { start: 65, end: 67, text: 'Pas moi.' },
];
let app;
let target;
async function ouvrir(origin, d, video) {
  base.pkgs = { f1: { id: 'f1', title: 'La Robe Volée', html: '', added: 0, origin, ...(d && { draftId: 'd1' }) } };
  base.state = d ? { 'draft:d1': brouillon(d) } : {};
  base.media = video ? { 'draft:d1:video': video } : {};
  const film = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  film.id = 'f1';
  target = document.createElement('div');
  document.body.append(target);
  app = mount(SourceFilm, { target, props: { film, retour: 'Retour au montage', onretour: vi.fn() } });
  await vi.waitFor(() => expect(target.textContent).not.toContain('Lecture de la source'));
}
afterEach(async () => {
  if (app) await unmount(app);
  target?.remove();
  app = target = undefined;
});

// La popup d’avant montrait la même fiche pour tous les films : elle taisait la vidéo pourtant gardée par le projet.
test('un film tiré de TikTok rend sa vidéo, ses images, son texte et ce qui a été demandé', async () => {
  await ouvrir(
    'claude',
    {
      url: 'https://www.tiktok.com/@robe/video/1',
      author: 'robe',
      desc: 'Elle a tout vu',
      transcript: cues.map((c) => c.text).join('\n'),
      sourceCues: cues,
      frames: [{ t: 65, data: 'data:image/jpeg;base64,AA' }],
      ctype: 'Verre',
      options: ['humour'],
    },
    new Blob(['mp4'], { type: 'video/mp4' }),
  );
  expect(target.querySelector('h2').textContent).toBe('Vidéo TikTok de @robe');
  expect(target.querySelector('a[target=_blank]').href).toBe('https://www.tiktok.com/@robe/video/1');
  expect(target.textContent).toContain('Avec de l’humour');
  // Relire un passage : la réplique et l’image clé mènent au même instant de la vidéo.
  const lecteur = target.querySelector('video');
  [...target.querySelectorAll('li button')].find((b) => b.textContent.includes('Pas moi.')).click();
  expect(lecteur.currentTime).toBe(65);
  lecteur.currentTime = 0;
  target.querySelector('img[alt="Image clé 1"]').closest('button').click();
  expect(lecteur.currentTime).toBe(65);
});

test('un scénario importé prend toute la page, sans promettre une vidéo ni une demande', async () => {
  await ouvrir('fichier');
  expect(target.querySelector('h2').textContent).toBe('Scénario importé');
  expect(target.querySelector('video')).toBeNull();
  expect(target.textContent).not.toContain('Ta demande');
  expect(target.querySelectorAll('section[aria-labelledby=tSourcePersos] li')).toHaveLength(2);
  // Les scènes se lisent dans Histoire, l’étape voisine : les répéter ici noyait l’origine du film.
  expect(target.textContent).not.toContain('La Robe Disparue');
});

test('une idée de film montre l’idée, jamais une transcription vide', async () => {
  await ouvrir('claude', { idea: 'Une patineuse vend ses patins.' });
  expect(target.textContent).toContain('Une patineuse vend ses patins.');
  expect(target.textContent).not.toContain('Transcription');
});

test('une adresse qui n’est pas en https n’est jamais proposée au clic', async () => {
  await ouvrir('claude', { url: 'javascript:alert(1)', transcript: 'Bonjour' });
  expect(target.querySelector('a')).toBeNull();
});

test('chaque origine dit d’où part le film et ce qui manque', () => {
  const titre = (origine, d, video = null) => presenterSource({ origine, brouillon: d && brouillon(d), video }).titre;
  expect(titre('claude')).toBe('Source introuvable');
  expect(titre('fichier')).toBe('Scénario importé');
  expect(titre('claude', { idea: '', bible: { nom: 'Les Fruits', episode: 2 } })).toBe('Les Fruits · Épisode 2');
  expect(titre('claude', { idea: 'x' })).toBe('Idée originale');
  expect(titre('claude', { transcript: 'x', tsource: FILM_SCRIPT })).toBe('Variante d’un film');
  expect(titre('claude', {}, '/media/1')).toBe('Vidéo importée');
  expect(titre('claude', { transcript: 'x' })).toBe('Texte de départ');
  // Une vidéo refusée par TikTok ne doit pas laisser croire qu’elle se trouve sur l’ordinateur.
  expect(presenterSource({ origine: 'claude', brouillon: brouillon({ url: 'https://www.tiktok.com/x' }), video: null }).aide).toMatch(
    /n’a pas été enregistrée/,
  );
});

test('un ancien film sans lien ne prend pas la source d’un autre quand deux brouillons se ressemblent', async () => {
  const film = { id: 'f1', title: '', html: '<h1>x</h1>', added: 0, origin: 'claude' };
  base.state = { 'draft:a': brouillon({ id: 'a', pkgHtml: film.html }), 'draft:a:video': 'x' };
  expect((await brouillonDuFilm(film)).id).toBe('a');
  base.state['draft:b'] = brouillon({ id: 'b', pkgHtml: film.html });
  expect(await brouillonDuFilm(film)).toBeUndefined();
});

test('un texte corrigé à la main perd ses repères de temps et sa traduction, qui ne lui correspondent plus', () => {
  const d = brouillon({ transcript: 'Qui a pris ma robe ?\nPas moi.', sourceCues: cues });
  d.translation = { source: JSON.stringify(cues.map((c) => c.text)), lines: ['A', 'B'], use: true };
  expect(paroles(d).original[1]).toEqual({ debut: 65, texte: 'Pas moi.' });
  expect(paroles(d).francais[1]).toEqual({ debut: 65, texte: 'B' });
  d.transcript = 'Qui a pris ma robe ?\nPas moi, elle.';
  expect(paroles(d).original[1]).toEqual({ debut: undefined, texte: 'Pas moi, elle.' });
  expect(paroles(d).francais).toBeUndefined();
});

test('l’en-tête du scénario devient une fiche lisible, sans perdre une ligne inconnue', () => {
  expect(
    ficheScenario([
      'Moteur : 💔 Trahison',
      'Parties : STANDALONE',
      '📌 EN UNE PHRASE : Elle veut sa robe.',
      '📌 LE PRIX FINAL : une amie',
      'Elle dit STANDALONE',
    ]),
  ).toEqual({
    phrase: 'Elle veut sa robe.',
    lignes: [
      { nom: 'Thème', valeur: '💔 Trahison' },
      { nom: 'Parties', valeur: 'Une seule' },
      { nom: 'Le prix final', valeur: 'une amie' },
    ],
    notes: ['Elle dit STANDALONE'],
  });
});
