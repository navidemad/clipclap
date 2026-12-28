import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Deliverables from '../src/components/produce/Deliverables.svelte';
import ExportFilm from '../src/components/produce/ExportFilm.svelte';
import PublicationFilm from '../src/components/produce/PublicationFilm.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

const film = { jeton: 'j', relatif: 'Studio/film.mp4', id: 1, taille: 1, mode: 'incrustes' };
let app, target, ancien, onpublier;
beforeEach(() => {
  onpublier = vi.fn();
  ancien = { montage: window.studio.montage, telephone: window.studio.telephone };
  window.studio.montage = { gains: async () => [0], montrer: vi.fn(async () => {}) };
  window.studio.telephone = { ouvrir: vi.fn(), fermer: vi.fn(async () => {}) };
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.ready = {};
  production.montageError = '';
});
afterEach(async () => {
  if (app) await unmount(app);
  Object.assign(window.studio, ancien);
  vi.restoreAllMocks();
});
const verif = (propositions = []) => ({ propositions: () => propositions, calages: [] });
async function ouvrir(rendu, reste = {}) {
  if (app) await unmount(app);
  target = document.createElement('div');
  app = mount(ExportFilm, {
    target,
    props: { rendu, clips: [], verification: verif(), selected: 1, onmontage() {}, onscene() {}, onpublier, ...reste },
  });
  await tick();
}
const principales = () => [...target.querySelectorAll('button.bg-drama')].map((b) => b.textContent.trim());

/** La publication d’un film dont le MP4 existe. */
async function publier(rendu = {}, reste = {}) {
  if (app) await unmount(app);
  target = document.createElement('div');
  app = mount(PublicationFilm, {
    target,
    props: {
      rendu: { projet: 'p', film, ...rendu },
      clips: [],
      verification: verif(),
      onexport() {},
      onrevoir() {},
      onminiature() {},
      ...reste,
    },
  });
  await tick();
}
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);

test('une seule action principale par état : créer le MP4, puis passer à la publication, et le recréer d’abord après un échec', async () => {
  await ouvrir({ projet: 'p' });
  expect(principales()).toEqual(['Créer le MP4']);
  await ouvrir({ projet: 'p', film });
  expect(principales()).toEqual(['Passer à la publication']);
  target.querySelector('#nextStep').click();
  expect(onpublier).toHaveBeenCalledOnce();
  await ouvrir({ projet: 'p', film, erreur: 'Montage arrêté.' });
  expect(principales()).toEqual(['Recréer le MP4']);
  await ouvrir({ projet: 'p', etape: 'Assemblage', progression: 0.5 });
  expect(principales()).toEqual([]);
});

// Deux écrans montraient le même film. L’export ne sert plus qu’à le préparer : même avec un MP4, il dit ce qui reste à revoir.
test('l’export garde ses scènes à revoir une fois le MP4 créé, et laisse le film à la publication', async () => {
  production.buildJobs();
  vi.spyOn(production, 'calage').mockReturnValue('cale');
  const clips = [{ n: 1, title: 'Titre 1', line: '', url: '/m/1', report: { warnings: [], first: 'data:1' } }];
  const proposition = { cle: 'video:1', nature: 'video', n: 1, constats: ['Un bras en trop.'], correction: '', sure: true };
  await ouvrir({ projet: 'p', film }, { clips, verification: verif([proposition]) });
  expect(target.querySelectorAll('[aria-label="Scènes à revoir"] button')).toHaveLength(1);
  expect(target.textContent).toContain('Ton MP4 existe déjà');
  expect(target.innerHTML).not.toContain('/films/j');
});

test('le vrai MP4 se lit d’un clic sur l’image et s’arrête d’un autre, avec l’instant sous le film', async () => {
  const lire = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const arreter = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  await publier();
  expect(lire).not.toHaveBeenCalled();
  const image = target.querySelector('figure button');
  const video = target.querySelector('figure video');
  image.click();
  expect(lire).toHaveBeenCalledOnce();
  video.dispatchEvent(new Event('play'));
  await tick();
  expect(image.getAttribute('aria-label')).toBe('Pause');
  image.click();
  expect(arreter).toHaveBeenCalledOnce();
  const instant = target.querySelector('input[aria-label="Instant du film"]');
  instant.value = '0.5';
  instant.dispatchEvent(new Event('input', { bubbles: true }));
  expect(video.currentTime).toBe(0.5);
});

test('le film exporté se regarde toujours dans l’habillage de TikTok, sans interrupteur', async () => {
  await publier();
  expect(target.querySelector('figure').textContent).toContain('Accueil');
  expect(target.querySelector('[role=switch]')).toBeNull();
});

test('un film déplacé hors de ClipClap dit quoi faire, et le bouton est sur la même page', async () => {
  await publier();
  target.querySelector('figure video').dispatchEvent(new Event('error'));
  await tick();
  expect(target.querySelector('[role=alert]').textContent).toContain('Recréer le MP4');
  expect(bouton('Recréer le MP4')).toBeTruthy();
  expect(bouton('Montrer le fichier')).toBeTruthy();
});

// Sans passer par l’export, le rendu se suivrait nulle part et sa fin ne ramènerait pas à la publication.
test('recréer le MP4 depuis la publication ouvre l’export puis lance le rendu, et ne se propose plus pendant ce temps', async () => {
  const ordre = [];
  vi.spyOn(production, 'creerFilm').mockImplementation(async () => void ordre.push('rendu'));
  await publier({}, { onexport: () => ordre.push('export') });
  bouton('Recréer le MP4').click();
  expect(ordre).toEqual(['export', 'rendu']);
  await publier({ etape: 'Assemblage' });
  expect(bouton('Recréer le MP4')).toBeUndefined();
});

// « Vérifié » sans dire quoi laissait croire que l’histoire et les images l’étaient aussi.
test('un MP4 au bon format n’efface pas les scènes signalées : la publication les rappelle, sans bloquer l’envoi', async () => {
  production.buildJobs();
  vi.spyOn(production, 'calage').mockReturnValue('cale');
  const onrevoir = vi.fn();
  const clips = [{ n: 1, title: 'Titre 1', line: '', url: '/m/1', report: { warnings: [] } }];
  const proposition = { cle: 'video:1', nature: 'video', n: 1, constats: ['Un bras en trop.'], correction: '', sure: true };
  await publier({}, { clips, verification: verif([proposition]), onrevoir });
  expect(target.textContent).toContain('Fichier MP4 vérifié');
  expect(target.textContent).toContain('la scène 1 attend encore ton regard');
  expect(principales()).toEqual(['Envoyer vers mon téléphone']);
  bouton('Revoir au montage').click();
  expect(onrevoir).toHaveBeenCalledWith(1);
  await publier({}, { clips: [{ ...clips[0] }] });
  expect(target.textContent).not.toContain('attend encore ton regard');
});

test('l’export ne montre que l’export : la musique et les fichiers attendent la publication', async () => {
  for (const rendu of [{ projet: 'p' }, { projet: 'p', film }]) {
    await ouvrir(rendu);
    expect(target.textContent).not.toMatch(/Musique|Fichiers du film|montage manuel|téléphone/);
  }
});

test('la publication réunit le texte, la musique et son style, l’envoi et la sauvegarde, sans fenêtre', async () => {
  production.pkg.meta = ['Musique : Revanche, scène 2 — il prouve qu’il avait raison.'];
  production.buildJobs();
  production.ready = { 'video:1': true };
  await publier();
  expect(principales()).toEqual(['Envoyer vers mon téléphone']);
  expect(target.querySelector('[aria-label="Musique proposée"]').textContent).toContain('Phonk brésilien');
  // Les compteurs de fichiers n’aidaient à rien décider ici. Les deux gestes, eux, n’ont pas d’autre place.
  const fichiers = target.querySelector('[aria-label="Fichiers du film"]');
  expect([...fichiers.querySelectorAll('button')].map((b) => b.textContent.trim())).toEqual([
    'Sauvegarder le projet (.studio)',
    'Copier les images et vidéos',
  ]);
  expect(fichiers.querySelector('dl')).toBeNull();
  // Le film se regarde à côté de ce qu’on écrit pour lui : un seul lecteur, qui attend un clic.
  const lecteurs = [...target.querySelectorAll('video:not([hidden])')];
  expect(lecteurs.map((v) => v.getAttribute('src'))).toEqual(['/films/j']);
  expect(lecteurs[0].autoplay).toBe(false);
});

test('copier les fichiers d’un film monté ajoute les scripts de secours, sauf si la copie a échoué', async () => {
  if (app) await unmount(app);
  target = document.createElement('div');
  production.buildJobs();
  production.ready = { 'video:1': true };
  const copier = vi.spyOn(production, 'saveAll').mockResolvedValue();
  const scripts = vi.spyOn(production, 'exportMontage').mockResolvedValue();
  app = mount(Deliverables, { target, props: { filmReady: true, outLabel: 'Studio/Film', montage: true } });
  await tick();
  const copie = bouton('Copier les images et vidéos');
  copie.click();
  await vi.waitFor(() => expect(scripts).toHaveBeenCalledOnce());
  production.state.copyMissing = true;
  copie.click();
  await vi.waitFor(() => expect(copier).toHaveBeenCalledTimes(2));
  await tick();
  expect(scripts).toHaveBeenCalledOnce();
});

test('avant l’export, une scène signalée se voit et un clic y ramène ; sans rien à revoir, le film se dit prêt', async () => {
  production.buildJobs();
  vi.spyOn(production, 'calage').mockReturnValue('cale');
  const onscene = vi.fn();
  const clips = [1, 2].map((n) => ({ n, title: `Titre ${n}`, line: '', url: `/m/${n}`, report: { warnings: [], first: `data:${n}` } }));
  const propositions = [
    { cle: 'video:2', nature: 'video', n: 2, constats: ['Un bras en trop.', 'Durée trop courte.'], correction: '', sure: true },
  ];
  await ouvrir({ projet: 'p' }, { clips, verification: verif(propositions), onscene });
  const scenes = [...target.querySelectorAll('[aria-label="Scènes à revoir"] button')];
  expect(scenes).toHaveLength(1);
  expect(scenes[0].textContent).toMatch(/Scène 2 · Titre 2.*Un bras en trop\..*et 1 autre point/s);
  expect(scenes[0].querySelector('img').getAttribute('src')).toBe('data:2');
  scenes[0].click();
  expect(onscene).toHaveBeenCalledExactlyOnceWith(2);
  // Signaler n’interdit pas : créer le MP4 reste l’action principale.
  expect(principales()).toEqual(['Créer le MP4']);
  // Pendant le rendu, corriger une scène ferait échouer ce MP4 : la liste s’efface.
  await ouvrir({ projet: 'p', etape: 'Assemblage' }, { clips, verification: verif(propositions), onscene });
  expect(target.querySelector('[aria-label="Scènes à revoir"]')).toBeNull();
  await ouvrir({ projet: 'p' }, { clips });
  expect(target.textContent).toContain('Ton film est prêt à créer');
  expect(target.querySelector('[aria-label="Scènes à revoir"]')).toBeNull();
});

test('changer le dossier de tous les films ne se propose qu’après une copie ratée : au milieu d’un projet, on ne sait pas ce que ça ferait', async () => {
  const choisir = vi.spyOn(production, 'chooseOutDir').mockResolvedValue();
  const dossier = () => [...target.querySelectorAll('button')].find((b) => /dossier/i.test(b.textContent));
  for (const montage of [false, true]) {
    if (app) await unmount(app);
    production.state = { jobs: {} };
    target = document.createElement('div');
    app = mount(Deliverables, { target, props: { filmReady: true, outLabel: 'Studio/Film', montage } });
    await tick();
    expect(dossier()).toBeUndefined();
    production.state.copyMissing = true;
    await tick();
    expect(target.textContent).toContain('range tous tes films');
    expect(dossier().textContent.trim()).toBe('Changer le dossier des films');
    dossier().click();
  }
  expect(choisir).toHaveBeenCalledTimes(2);
});
