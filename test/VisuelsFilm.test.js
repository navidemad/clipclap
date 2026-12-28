import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import CompareImages from '../src/components/CompareImages.svelte';
import ProduceView from '../src/components/ProduceView.svelte';
import Viewer from '../src/components/Viewer.svelte';
import { production } from '../src/lib/production.svelte';
import { takeKey } from '../src/lib/takes';
import { lesImages, nombreImages, repereBande, visuelOuvert } from '../src/lib/visuels';
import { fixture, parse } from './load';

let app;
let target;
function film({ videos = true, texte = fixture('conforme') } = {}) {
  production.pkg = parse.parsePackage(parse.mdToHtml(texte));
  production.state = { jobs: {}, imagesApproved: true };
  production.buildJobs();
  production.ready = {};
  production.urls = {};
  for (const job of production.jobs) {
    if (job.kind === 'video' && !videos) continue;
    production.ready[job.out] = true;
    production.urls[job.out] = `/media/${job.out}`;
  }
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  vi.spyOn(production, 'preparerSousTitres').mockResolvedValue();
  target = document.createElement('div');
  document.body.append(target);
  app = mount(ProduceView, { target, props: { onview: vi.fn() } });
}
const fiche = () => target.querySelector('[aria-label="Visuel choisi"]');
const bouton = (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(texte));
async function ouvrir(onglet) {
  app.goToStep(onglet);
  await tick();
}
beforeEach(() => (window.scrollTo ??= () => {}));
afterEach(async () => {
  if (app) await unmount(app);
  target?.remove();
  app = undefined;
  production.state = { jobs: {} };
  vi.restoreAllMocks();
});

test('images validées : les trois anciens onglets mènent à la même page, avec le visuel qui leur correspond', async () => {
  film();
  // Planches, Images, Miniature : l’index vient encore du bandeau, de la file et de l’aperçu TikTok.
  for (const onglet of [4, 5, 6]) {
    await ouvrir(onglet);
    // Une seule partie, nommée : trois onglets vers la même page feraient croire à trois écrans.
    expect(app.onglets().map((o) => [o.nom, o.ici])).toEqual([['Tous les visuels', true]]);
    for (const titre of ['Personnages', 'Images de départ', 'Miniature TikTok']) expect(target.textContent).toContain(titre);
  }
  expect(bouton('Voir le storyboard')).toBeUndefined();
  expect(bouton('Retour au montage')).toBeTruthy();
});

test('sans vidéo, la page ramène aux vidéos et le storyboard sert encore à juger le rythme', async () => {
  film({ videos: false });
  await ouvrir(5);
  expect(bouton('Retour aux vidéos')).toBeTruthy();
  expect(bouton('Voir le storyboard')).toBeTruthy();
});

test('un film sans miniature propose de l’ajouter au lieu d’un écran vide', async () => {
  film({ texte: fixture('conforme').split('## 🖼️ MINIATURE')[0] });
  await ouvrir(5);
  bouton('Miniature').click();
  await tick();
  expect(fiche().textContent).toContain('sur ton profil');
  expect(fiche().textContent).toContain('Ajouter une miniature TikTok');
});

test('refaire une planche nomme les vidéos perdues avant d’envoyer quoi que ce soit', async () => {
  film();
  const envoi = vi.spyOn(production, 'runOne').mockResolvedValue();
  await ouvrir(5);
  bouton('Inès').click();
  await tick();
  bouton('Refaire').click();
  await tick();
  expect(fiche().textContent).toContain('les vidéos des scènes 2 et 3');
  expect(envoi).not.toHaveBeenCalled();
});

// Sans le savoir avant de cliquer, on craint de perdre une vidéo déjà payée ou de consommer une génération.
test('avant tout clic, une image dit ce que coûte une nouvelle version et ce que devient sa vidéo', async () => {
  film();
  await ouvrir(5);
  const texte = () => fiche().textContent.replace(/\s+/g, ' ');
  expect(texte()).toMatch(/Refaire ou Corriger avec l’IA · 1 génération sur ChatGPT/);
  expect(texte()).toMatch(/Si tu changes cette image · Le film perdra aussi .*vidéo.*dans les prises/);
  // Rien n’en dépend : l’avertissement n’a pas lieu d’être.
  vi.spyOn(production, 'suites').mockReturnValue(undefined);
  await unmount(app);
  target.remove();
  film();
  await ouvrir(5);
  expect(texte()).not.toContain('Si tu changes cette image');
});

test('à côté d’un grand visuel, chaque action est un bouton visible et aucun menu ne la cache', async () => {
  film();
  await ouvrir(5);
  const textes = [...fiche().querySelectorAll('button')].filter((b) => !b.closest('dialog')).map((b) => b.textContent.trim());
  for (const action of [
    'Refaire',
    'Corriger avec l’IA',
    'Télécharger',
    'Comparer une variante',
    'Copier la consigne',
    'Remplacer par un fichier',
  ])
    expect(textes).toContain(action);
  expect(fiche().querySelector('[role=menu]')).toBeNull();
});

test('images à valider : l’accord est en bas, une seule fois, et le menu d’une image porte toutes ses actions', async () => {
  film({ videos: false });
  production.state.imagesApproved = false;
  await tick();
  const barre = target.querySelector('[aria-label="Valider les images"]');
  const galerie = [...target.querySelectorAll('[aria-label="Images du film"]')].find((g) => g.querySelector('article'));
  // Après les images dans l’ordre de lecture, et sans second bouton principal en tête de page.
  expect(galerie.compareDocumentPosition(barre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(target.querySelectorAll('#nextStep')).toHaveLength(1);
  expect(barre.textContent).toContain('ne lance aucune vidéo');
  // « Relire les 4 images » laissait croire que c’était au créateur de relire.
  expect(target.textContent).toMatch(/Demander à (?:Claude|ChatGPT) de relire les 3 images et la miniature/);
  expect(target.textContent).toContain('compte dans ton abonnement');
  const premiere = galerie.querySelector('article');
  const visibles = [...premiere.querySelectorAll('button')]
    .filter((b) => !b.closest('[role=menu], dialog'))
    .map((b) => b.getAttribute('aria-label'));
  expect(visibles).toEqual(['Agrandir : Image de départ, scène 1', 'Plus d’actions · Image de départ, scène 1']);
  const menu = premiere.querySelector('[role=menu]').textContent;
  for (const action of ['Télécharger', 'Corriger avec l’IA', 'Remplacer par un fichier', 'Compte pour une génération de plus'])
    expect(menu).toContain(action);
  const accord = vi.spyOn(production, 'approveImages').mockResolvedValue();
  bouton('Valider les 3 images et la miniature').click();
  expect(accord).toHaveBeenCalledOnce();
});

test('l’image ouverte en grand offre les mêmes actions que son menu, et les suit d’une image à l’autre', async () => {
  film();
  const boite = document.createElement('div');
  document.body.append(boite);
  const viewer = mount(Viewer, { target: boite, props: { src: '/media/char:MAELLE', imageKey: 'char:MAELLE' } });
  try {
    await tick();
    const bouton = (texte) => [...boite.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
    for (const action of ['Refaire', 'Télécharger', 'Copier la consigne', 'Remplacer par un fichier']) expect(bouton(action)).toBeTruthy();
    bouton('Suivante').click();
    await tick();
    expect(bouton('Refaire').getAttribute('aria-label')).toContain('Inès');
  } finally {
    await unmount(viewer);
    boite.remove();
  }
});

test('une image retirée du film laisse la place à la première qui existe', () => {
  const jobs = [
    { group: 'char', kind: 'image', out: 'char:INES' },
    { group: 'scene', kind: 'image', out: 'scene:1' },
    { group: 'scene', kind: 'video', out: 'video:1' },
  ];
  expect(visuelOuvert('scene:9', jobs)).toBe('scene:1');
  expect(visuelOuvert('video:1', jobs)).toBe('scene:1');
  expect(visuelOuvert('', jobs.slice(0, 1))).toBe('char:INES');
  expect(visuelOuvert('mini', jobs)).toBe('mini');
});

test('la miniature se compte à part des images, au singulier comme au pluriel', () => {
  const lot = (scenes, minis) => [...Array(scenes).fill({ group: 'scene' }), ...Array(minis).fill({ group: 'mini' }), { group: 'char' }];
  expect(lesImages(lot(9, 1))).toBe('les 9 images et la miniature');
  expect(lesImages(lot(1, 1))).toBe('l’image et la miniature');
  expect(lesImages(lot(0, 1))).toBe('la miniature');
  expect(lesImages(lot(2, 3))).toBe('les 2 images et les 3 miniatures');
  expect(lesImages(lot(0, 0))).toBe('');
  expect(nombreImages(lot(1, 0))).toBe('1 image');
});

// Quatre images et demie visibles : dire « 1 à 5 » ferait croire la cinquième vue.
test('le repère de la bande ne compte que les images entières et suit le défilement', () => {
  const images = Array.from({ length: 10 }, (_, i) => ({ debut: i * 327, fin: i * 327 + 315 }));
  expect(repereBande(0, 1513, images)).toBe('Images 1 à 4 sur 10');
  expect(repereBande(1286, 1513, images)).toBe('Images 5 à 8 sur 10');
  expect(repereBande(10 * 327 - 12 - 1505, 1513, images)).toBe('Images 7 à 10 sur 10');
  expect(repereBande(400, 200, images)).toBe('Image 2 sur 10');
});

// La page promettait une ancienne prise alors qu’aucun bouton ne l’ouvrait.
test('reprendre une ancienne prise n’est promis que s’il en existe une', async () => {
  film();
  await ouvrir(5);
  expect(target.textContent).not.toContain('ancienne prise');
  production.state.takes = [takeKey('char:INES')];
  await tick();
  expect(production.takesFor('char:INES')).toHaveLength(1);
  expect(target.textContent).toContain('reprendre une ancienne prise');
});

test('la fiche de la miniature annonce le texte de la prochaine version, tel que ChatGPT le recevra', async () => {
  film();
  production.state.thumbnail = { title: 'La robe volée ', part: '2', moment: '', refs: ['char:INES'] };
  production.buildJobs();
  await ouvrir(6);
  bouton('Miniature').click();
  await tick();
  expect(fiche().textContent).toContain('Prochaine version : « La robe volée » et « PARTIE 2 »');
});

test('avant une variante, aucune conséquence n’est annoncée ; avec elle, le choix se fait à côté des planches', async () => {
  film();
  const boite = document.createElement('div');
  document.body.append(boite);
  const job = production.jobs.find((j) => j.kind === 'image' && j.group === 'scene' && j.refs.some((r) => production.urls[r]));
  const comparer = mount(CompareImages, { target: boite, props: { job, onclose: () => {} } });
  try {
    await tick();
    const bouton = (texte) => [...boite.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
    expect(bouton('Utiliser la variante')).toBeUndefined();
    expect(boite.textContent).not.toContain('Si tu prends la variante');
    const data = new DataTransfer();
    data.items.add(new File(['x'], 'variante.png', { type: 'image/png' }));
    const depot = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(depot, 'dataTransfer', { value: data });
    boite.querySelector('[aria-label="Zone de dépôt de la variante"]').dispatchEvent(depot);
    await tick();
    const image = boite.querySelector('img[alt="Variante à comparer"]');
    Object.defineProperty(image, 'naturalWidth', { value: 540 });
    Object.defineProperty(image, 'naturalHeight', { value: 960 });
    image.dispatchEvent(new Event('load'));
    await tick();
    expect(boite.textContent).toContain('Si tu prends la variante');
    // Une colonne étroite ne laissait pas juger les visages : tout est dans une fenêtre, planches comprises.
    const fenetre = boite.querySelector('dialog[open]');
    expect(fenetre.querySelectorAll('[aria-label="Planches à comparer"] img').length).toBeGreaterThan(0);
    expect(fenetre.contains(bouton('Utiliser la variante'))).toBe(true);
  } finally {
    await unmount(comparer);
    boite.remove();
  }
});
