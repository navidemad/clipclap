import { mount, tick, unmount } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';
import HistoireFilm from '../src/components/produce/HistoireFilm.svelte';
import { histoire, TEXTE_FIGE, verrouCommun } from '../src/lib/histoire';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

let app;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  production.pkg = null;
  production.state = { jobs: {} };
  production.ready = {};
  production.urls = {};
});
const lire = (nom = 'conforme') => parse.parsePackage(parse.mdToHtml(fixture(nom)));
function ouvrir(film, props = {}) {
  production.pkg = film;
  production.buildJobs();
  const target = document.createElement('div');
  app = mount(HistoireFilm, {
    target,
    props: { film: production.pkg, retour: 'Retour au montage', onview: vi.fn(), onretour: vi.fn(), ...props },
  });
  return target;
}
const bouton = (target, texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(texte));

test('l’histoire distingue les mots prononcés des indications et ne devine pas une voix ambiguë', () => {
  const film = lire();
  film.chars.push({ ...film.chars[1], name: 'Léa' });
  const [first, second] = ouvrir(film).querySelectorAll('ol article');
  // Nom, puis texte entre guillemets : une réplique se reconnaît sans lire le reste de la carte.
  expect(first.querySelector('blockquote').textContent.replace(/\s+/g, ' ').trim()).toBe('Maëlle « Ma robe ?! Qui a fait ça ? »');
  expect(first.querySelector('blockquote strong').getAttribute('style')).toContain('color');
  // Le prompt envoyé à l’IA n’est pas le texte à relire : la carte ne porte qu’un bouton.
  expect(first.textContent).not.toContain('question choquée');
  // Ce qui se dit, en français, passe avant ce qui s’adresse à l’IA.
  expect(
    first.querySelector('blockquote').compareDocumentPosition(bouton(first, 'Consigne pour l’IA')) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(second.querySelector('strong')).toBeNull();
  expect(second.textContent).toContain("Je n'ai rien vu.");
  expect(second.textContent).not.toContain('RÉPLIQUE 1');
});

// Dépliée dans la carte, la consigne anglaise étirait toute la page et laissait un grand vide à côté.
test('la consigne anglaise s’ouvre dans une fenêtre, et se copie même sans presse-papiers', async () => {
  const target = ouvrir(lire());
  document.body.append(target);
  await tick();
  const [first] = target.querySelectorAll('ol article');
  const hauteur = first.textContent;
  bouton(first, 'Consigne pour l’IA').click();
  await tick();
  const fenetre = target.querySelector('dialog[open]');
  expect(fenetre.textContent).toContain('Scène 1');
  expect(fenetre.querySelector('textarea').value).toContain('question choquée');
  expect(first.textContent).toBe(hauteur);
  const ecrire = vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(new Error());
  vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel', clipboard: { writeText: ecrire } });
  bouton(fenetre, 'Copier la consigne').click();
  await tick();
  expect(ecrire).toHaveBeenCalledExactlyOnceWith(fenetre.querySelector('textarea').value);
  expect(fenetre.querySelector('[role=alert]')).toBeNull();
  bouton(fenetre, 'Copier la consigne').click();
  await vi.waitFor(() => expect(fenetre.querySelector('[role=alert]').textContent).toContain('Copie le texte sélectionné'));
  vi.unstubAllGlobals();
  target.remove();
});

test('résumé, répliques et personnages se lisent ensemble, sans onglet à ouvrir', () => {
  const film = lire();
  const target = ouvrir(film);
  const cartes = target.querySelectorAll('ol article');
  expect(cartes).toHaveLength(film.scenes.length);
  expect(cartes[0].textContent).toContain('On découvre que la robe a disparu.');
  // Un bouton par personnage, plus « Tout le monde ».
  expect(target.querySelectorAll('[aria-label="Qui parle"] button')).toHaveLength(film.chars.length + 1);
  expect(target.querySelector('nav')).toBeNull();
});

test('choisir un personnage ne laisse que ses répliques et montre sa voix, « Tout le monde » rend le film entier', async () => {
  const film = lire();
  const target = ouvrir(film);
  const { nom, char, repliques } = histoire(film).personnages.find((p) => p.repliques);
  const dites = () => [...target.querySelectorAll('ol blockquote')];
  const scenes = () => target.querySelectorAll('ol article').length;
  const total = dites().length;
  const fiche = () => target.querySelector('[aria-label="Personnage choisi"]');
  expect(total).toBeGreaterThan(repliques);
  expect(fiche()).toBeNull();
  bouton(target, nom).click();
  await tick();
  expect(bouton(target, nom).getAttribute('aria-pressed')).toBe('true');
  expect(dites()).toHaveLength(repliques);
  expect(dites().every((r) => r.querySelector('strong').textContent === nom)).toBe(true);
  // Une scène où il se tait n’aide pas à relire son rôle.
  expect(scenes()).toBeLessThan(film.scenes.length);
  expect(fiche().textContent).toContain(char.voice);
  // Relire un rôle : une ligne par scène, sans le résumé ni la consigne qui remplissaient de grandes cartes.
  const ligne = target.querySelector('ol article');
  expect(bouton(ligne, 'Corriger').textContent.trim()).toBe('Corriger');
  expect(bouton(ligne, 'Consigne pour l’IA')).toBeUndefined();
  expect(ligne.textContent).not.toContain('On découvre que la robe a disparu.');
  bouton(target, 'Tout le monde').click();
  await tick();
  expect(dites()).toHaveLength(total);
  expect(scenes()).toBe(film.scenes.length);
  expect(fiche()).toBeNull();
});

test('une réplique se corrige depuis l’histoire tant que sa scène n’a pas de vidéo', async () => {
  const film = lire();
  const target = ouvrir(film);
  production.ready['video:1'] = true;
  await tick();
  const [first, second] = target.querySelectorAll('ol article');
  // Une vidéo déjà reçue garde l’ancienne voix : modifier le texte ferait mentir les sous-titres.
  expect(first.textContent).toContain(TEXTE_FIGE);
  expect(bouton(first, 'Corriger les répliques')).toBeUndefined();
  expect(bouton(second, 'Corriger les répliques')).toBeTruthy();
  for (const { n } of film.scenes) production.ready[`video:${n}`] = true;
  await tick();
  // Le même refus sur dix cartes noierait le texte : il se dit une fois.
  expect(target.textContent.split('figé')).toHaveLength(2);
});

test('l’éditeur dit de qui est chaque réplique et prévient dès l’écriture si le texte ne tient pas', async () => {
  const film = lire();
  const target = ouvrir(film);
  document.body.append(target);
  const [first] = target.querySelectorAll('ol article');
  bouton(first, 'Corriger les répliques').click();
  await vi.waitFor(() => expect(first.querySelector('input')).toBeTruthy());
  const champ = first.querySelector('input');
  expect(champ.closest('label').textContent).toContain('Réplique 1 · Maëlle');
  expect(first.textContent).toMatch(/\d+ mots à dire en [\d,]+ s environ/);
  expect(first.textContent).not.toContain('parle trop vite');
  champ.value = 'mot '.repeat(60);
  champ.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
  expect(first.textContent).toContain('La scène 1 parle trop vite.');
  target.remove();
});

test('le verrou commun ne s’annonce que s’il touche toutes les scènes parlées', () => {
  expect(verrouCommun([])).toBe('');
  expect(verrouCommun([undefined, TEXTE_FIGE])).toBe('');
  expect(verrouCommun([TEXTE_FIGE, 'Attends la fin de la production.'])).toBe('');
  expect(verrouCommun([TEXTE_FIGE])).toBe(TEXTE_FIGE);
  expect(verrouCommun([TEXTE_FIGE, TEXTE_FIGE])).toContain('Les vidéos existent déjà');
  expect(verrouCommun(['Attends la fin de la production.', 'Attends la fin de la production.'])).toContain('plus tard');
});

test('l’image de départ s’agrandit depuis sa scène et une image manquante le dit', async () => {
  const onview = vi.fn();
  const target = ouvrir(lire(), { onview });
  const [first, second] = target.querySelectorAll('ol article');
  production.urls['scene:1'] = '/media/1';
  production.ready['scene:1'] = true;
  await tick();
  first.querySelector('button[aria-label^="Agrandir"]').click();
  expect(onview).toHaveBeenCalledExactlyOnceWith('/media/1', false, 'scene:1');
  expect(second.textContent).toContain('Image à venir');
});

test('les répliques retirées de la consigne ne laissent pas de lignes vides en série', () => {
  const film = lire();
  film.scenes[0].vid = `Un plan fixe.\n\nRÉPLIQUE 1 — ${film.chars[0].name} : "Bonjour."\n\n\nRYTHME : vif`;
  expect(histoire(film).scenes[0].notes[0]).toBe('Un plan fixe.\n\nRYTHME : vif');
});
