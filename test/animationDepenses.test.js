import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ConfirmationMagi from '../src/components/ConfirmationMagi.svelte';
import EcranAnimation from '../src/components/produce/EcranAnimation.svelte';
import ProblemList from '../src/components/produce/ProblemList.svelte';
import ProduceStatus from '../src/components/produce/ProduceStatus.svelte';
import RefaireVideo from '../src/components/produce/RefaireVideo.svelte';
import { plansFilm } from '../src/lib/plansFilm';
import { production as p } from '../src/lib/production.svelte';
import { settings } from '../src/lib/settings.svelte';
import { Verification } from '../src/lib/verification.svelte';
import { VisualReview } from '../src/lib/visual.svelte';
import { fixture, parse } from './load';

let app;
let cible;
beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= () => {};
  p.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  p.state = { jobs: {}, imagesApproved: true };
  p.buildJobs();
  p.ready = Object.fromEntries(p.jobs.filter((j) => j.kind === 'image').map((j) => [j.out, true]));
  settings.moteurVideo = 'wan';
  vi.spyOn(p, 'magiAJour').mockReturnValue(true);
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  settings.moteurVideo = 'grok';
  p.aConfirmer = undefined;
  p.ready = {};
  p.urls = {};
  p.state = { jobs: {} };
  vi.restoreAllMocks();
});
function ouvrir(composant, props = {}) {
  cible = document.createElement('div');
  app = mount(composant, { target: cible, props });
}
const bouton = (texte) => [...cible.querySelectorAll('button')].find((b) => b.textContent.includes(texte));
const signalee = (n) => ({
  n,
  title: 'Essai',
  url: `blob:${n}`,
  line: '',
  expected: 6,
  report: { warnings: ['L’image change d’un coup.'] },
});
const etat = (props = {}) =>
  ouvrir(ProduceStatus, {
    head: { path: 'Vidéos', title: 'Génère les vidéos' },
    animation: true,
    d1: true,
    d3: false,
    problems: [],
    reviewed: [],
    onview: vi.fn(),
    onshow: vi.fn(),
    onselect: vi.fn(),
    ...props,
  });

// Le premier clic payant doit être le moins cher : tout le lot partait d’un seul bouton, l’essai conseillé était replié.
test('à la première dépense, l’essai d’une scène passe devant le lot, avec son montant', async () => {
  const total = p.jobs.filter((j) => j.kind === 'video').length;
  etat();
  await tick();
  const essai = cible.querySelector('[aria-label="Essai conseillé"] button');
  expect(essai.textContent).toMatch(/Tester la scène \d+ · environ \d+,\d\d\s\$US/);
  expect(essai.classList.contains('bg-drama')).toBe(true);
  const lot = cible.querySelector('#nextStep');
  expect(lot.textContent).toContain(`Voir le prix des ${total} vidéos`);
  expect(lot.classList.contains('bg-drama')).toBe(false);
  // Une vidéo reçue : le conseil est suivi, le lot redevient la suite normale.
  p.ready['video:1'] = true;
  await tick();
  expect(cible.querySelector('[aria-label="Essai conseillé"]')).toBeNull();
  expect(cible.querySelector('#nextStep').classList.contains('bg-drama')).toBe(true);
});

test('avec un abonnement, rien ne se paie à la vidéo : le lot reste l’action principale', async () => {
  settings.moteurVideo = 'grok';
  etat();
  await tick();
  expect(cible.querySelector('[aria-label="Essai conseillé"]')).toBeNull();
  expect(cible.querySelector('#nextStep').classList.contains('bg-drama')).toBe(true);
});

// Relancer le lot renvoyait la scène refusée telle quelle, sur un clic payant.
test('une scène refusée se corrige avant de repayer : la relance passe en second', async () => {
  p.state.magi = { 2: { texte: 'Texte refusé', source: 'x' } };
  p.state.jobs = { 'vid:2': { st: 'err', err: 'Contenu refusé.', code: 'contenu' } };
  const run = vi.fn();
  ouvrir(ProblemList, { problems: p.problemes, suite: { label: 'Générer les 8 vidéos', detail: '', run }, onshow: vi.fn() });
  await tick();
  expect(bouton('Modifier la scène 2').classList.contains('bg-drama')).toBe(true);
  expect(cible.querySelector('#nextStep').classList.contains('bg-drama')).toBe(false);
  expect(run).not.toHaveBeenCalled();
});

test('refaire une vidéo se choisit à un seul endroit, et la correction s’écrit avant la demande', async () => {
  p.ready['video:1'] = true;
  p.urls['video:1'] = 'blob:1';
  const clip = signalee(1);
  const verification = new Verification(new VisualReview(), () => [clip]);
  const preparer = vi.spyOn(verification, 'preparer').mockResolvedValueOnce('Réessaie.').mockResolvedValue('');
  const onretry = vi.fn();
  ouvrir(RefaireVideo, { job: p.producer('video:1'), clip, verification, onretry });
  app.open();
  await tick();
  expect(cible.textContent).toMatch(/Une nouvelle vidéo coûte environ \d/);
  // Consigne non réécrite : la vidéo payée aurait le même défaut.
  bouton('Refaire avec cette correction').click();
  await vi.waitFor(() => expect(cible.querySelector('[role=alert]')?.textContent).toBe('Réessaie.'));
  expect(onretry).not.toHaveBeenCalled();
  bouton('Refaire avec cette correction').click();
  await vi.waitFor(() => expect(onretry).toHaveBeenCalledExactlyOnceWith(1));
  expect(preparer.mock.calls[0][1]).toBeTruthy();
});

test('garder une vidéo signalée mène à la suivante, sans repasser par la frise', async () => {
  const clips = [1, 2].map(signalee);
  for (const { n, url } of clips) {
    p.ready[`video:${n}`] = true;
    p.urls[`video:${n}`] = url;
  }
  const noter = vi.spyOn(p, 'noterAvis').mockResolvedValue();
  ouvrir(EcranAnimation, {
    absent: [],
    shots: plansFilm(p.timeline, clips, p),
    clips,
    selected: 1,
    rythme: false,
    outLabel: '',
    filmReady: false,
    late: false,
    verification: new Verification(new VisualReview(), () => clips),
    onretry: vi.fn(),
    onview: vi.fn(),
    onpreview: vi.fn(),
  });
  await tick();
  bouton('Garder et passer à la scène 2').click();
  await vi.waitFor(() => expect(cible.querySelector('#tScene').textContent).toContain('Scène 2'));
  expect(noter).toHaveBeenCalledExactlyOnceWith('video:1', expect.objectContaining({ gardee: true }));
});

// Cocher « j’ai vérifié » coûtait un clic, corriger en coûtait dix : le créateur payait une réplique coupée.
test('une réplique signalée se corrige dans la fenêtre du prix, qui ne se paie pas avec l’ancienne consigne', async () => {
  const ancien = window.studio.higgsfield;
  window.studio.higgsfield = { estimer: vi.fn(async () => ({ usd: 0.6 })) };
  vi.spyOn(p, 'verifierAvantPrix').mockResolvedValue([
    'Scène 1 · à 0 s, la réplique a 1 s pour être dite. Prévois 2 s.',
    'Scène 2 · l’image est coupée.',
  ]);
  const ecrire = vi.spyOn(p, 'ecrireMagi').mockResolvedValue();
  p.magiAJour.mockImplementation((n) => p.state.magi?.[n]?.source !== 'avant');
  const lancer = vi.fn();
  p.aConfirmer = { titre: 'Lot', moteur: 'wan', definition: '720p', taches: p.jobs.filter((j) => j.kind === 'video').slice(0, 2), lancer };
  try {
    ouvrir(ConfirmationMagi);
    await vi.waitFor(() => expect(bouton('Payer')).toBeTruthy());
    // Seule l’alerte sur une réplique se règle ici.
    expect([...cible.querySelectorAll('button')].filter((b) => b.textContent.includes('Corriger la réplique'))).toHaveLength(1);
    bouton('Corriger la réplique').click();
    await tick();
    expect(bouton('Corriger les répliques · Scène 1')).toBeTruthy();
    p.state.magi = { 1: { texte: 'ancien', source: 'avant' } };
    await vi.waitFor(() => expect(bouton('Réécrire la consigne')).toBeTruthy());
    expect(cible.textContent).not.toMatch(/Payer \d/);
    bouton('Réécrire la consigne').click();
    expect(ecrire).toHaveBeenCalledExactlyOnceWith([1], true);
    p.verifierAvantPrix.mockResolvedValue([]);
    p.state.magi = { 1: { texte: 'nouveau', source: 'après' } };
    await vi.waitFor(() => expect(bouton('Payer 1,20')?.disabled).toBe(false));
    expect(lancer).not.toHaveBeenCalled();
  } finally {
    window.studio.higgsfield = ancien;
  }
});
