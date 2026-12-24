import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ProduceView from '../src/components/ProduceView.svelte';
import { production } from '../src/lib/production.svelte';
import { visuelOuvert } from '../src/lib/visuels';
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
    expect(app.onglets()).toBe(false);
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
