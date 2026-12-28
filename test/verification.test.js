import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const records = new Map();
const copy = (value) => (value instanceof Blob ? value : structuredClone(value));
vi.mock('../src/lib/db', () => ({
  deleteProject: vi.fn(),
  projectNameKey: (key) => `__name:${key}`,
  get: vi.fn(async (s, k) => copy(records.get(s + k))),
  put: vi.fn(async (s, k, v) => void records.set(s + k, copy(v))),
  commit: vi.fn(async (writes) => {
    for (const [s, k, v] of writes) records.set(s + k, copy(v));
  }),
  keys: vi.fn(async () => []),
}));

import AlerteRythme from '../src/components/produce/AlerteRythme.svelte';
import ModifierScene from '../src/components/produce/ModifierScene.svelte';
import PropositionControle from '../src/components/produce/PropositionControle.svelte';
import { propositionsVideos } from '../src/lib/controles';
import { production as p } from '../src/lib/production.svelte';
import { avisGarde, avisValides, avisVideo, estGardee } from '../src/lib/relecture';
import { settings, storyWriter, writerName } from '../src/lib/settings.svelte';
import { Verification } from '../src/lib/verification.svelte';
import { fixture } from './load';

HTMLDialogElement.prototype.showModal ??= () => {};
let app;
function ouvrir(composant, props) {
  const cible = document.createElement('div');
  app = mount(composant, { target: cible, props });
  return cible;
}
const bouton = (cible, texte) => [...cible.querySelectorAll('button')].find((b) => b.textContent.trim() === texte);
const clip = (n, reste = {}) => ({
  n,
  title: 'Essai',
  expected: 6,
  line: 'Reviens !',
  url: `/media/${n}`,
  report: { warnings: [] },
  ...reste,
});

beforeEach(async () => {
  records.clear();
  await p.importText(fixture('conforme'));
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  p.running = false;
});

/** Contrôles simulés : `appels` garde l’ordre, `restantes` ce que chacun a encore à voir. */
function controles({ videos = [1], images = [1], lignes = [clip(1)] } = {}) {
  const appels = [];
  const visual = {
    error: '',
    restantes: videos,
    stop: vi.fn(),
    passe: vi.fn(async () => {
      appels.push('videos');
      visual.restantes = [];
    }),
  };
  vi.spyOn(p, 'imagesARelire').mockImplementation(() => images);
  vi.spyOn(p, 'relireImages').mockImplementation(async (planches) => {
    expect(planches).toBe(false);
    appels.push('images');
    images = [];
  });
  vi.spyOn(p.dialogues, 'check').mockImplementation(async (clips) => {
    appels.push(`dialogues ${clips.map((c) => c.n)}`);
    lignes = lignes.map((c) => ({ ...c, dialogue: { heard: 'Reviens !' } }));
  });
  return { appels, visual, verification: new Verification(visual, () => lignes) };
}

test('un seul clic enchaîne les contrôles, l’écoute locale d’abord, et un second ne redemande rien', async () => {
  const { appels, verification } = controles();
  expect(verification.reste).toEqual({ videos: 1, images: 1, dialogues: 1 });
  await verification.lancer();
  expect(appels).toEqual(['dialogues 1', 'images', 'videos']);
  expect(verification.etape).toBeUndefined();
  // Tout est connu : recliquer consommerait l’abonnement pour la même réponse.
  await verification.lancer();
  expect(appels).toHaveLength(3);
});

test('un compte en panne n’empêche pas les autres contrôles, et sa raison reste à l’écran', async () => {
  const { appels, visual, verification } = controles();
  visual.passe.mockImplementation(async () => {
    visual.error = 'Scène 1 · Analyse interrompue.';
  });
  p.relireImages.mockImplementation(async () => {
    p.erreurRelecture = { projet: p.pkg.id, texte: 'Limite atteinte.' };
  });
  await verification.lancer();
  expect(appels).toEqual(['dialogues 1']);
  expect(verification.erreurs).toEqual(['Limite atteinte.', 'Scène 1 · Analyse interrompue.']);
  p.erreurRelecture = undefined;
});

test('arrêter coupe l’envoi en cours et n’en commence aucun autre', async () => {
  const { appels, verification } = controles();
  const arret = vi.spyOn(p, 'arreterRelecture').mockImplementation(() => {});
  p.relireImages.mockImplementation(async () => verification.arreter());
  await verification.lancer();
  expect(arret).toHaveBeenCalledOnce();
  expect(appels).toEqual(['dialogues 1']);
  expect(verification.arretee).toBe(true);
  expect(verification.etape).toBeUndefined();
});

test('garder tel quel vaut pour cette prise seulement : une nouvelle vidéo redevient à vérifier', async () => {
  const alertes = [{ t: 2, detail: 'Deux badges.' }];
  await p.noterAvis('video:1', avisVideo('/media/a', alertes));
  await p.noterAvis('video:1', avisGarde('/media/a', p.state.avis['video:1']));
  const { avis } = records.get(`state${p.pkg.id}`);
  expect(estGardee(avis, 'video:1', '/media/a')).toBe(true);
  expect(estGardee(avis, 'video:1', '/media/b')).toBe(false);
  // Le contrôle déjà payé reste avec la décision.
  expect(avis['video:1'].alertes).toEqual(alertes);
  expect(avisValides(avis)).toBe(true);
  // Une sauvegarde modifiée à la main ne doit pas casser l’affichage du film.
  for (const faux of [[{ t: 'deux', detail: 'x' }], [{ t: 1, detail: ' ' }], [alertes[0], { ...alertes[0] }]])
    expect(avisValides({ 'video:1': { ...avis['video:1'], alertes: faux } })).toBe(false);
});

test('appliquer sur une vidéo demande d’abord un accord, et un prompt retouché à la main n’est jamais écrasé', async () => {
  p.ready['video:1'] = true;
  p.urls['video:1'] = '/media/1';
  const { verification } = controles();
  const appliquer = vi.spyOn(p, 'appliquerCorrection').mockResolvedValue(true);
  const [proposition] = propositionsVideos([
    clip(1, { findings: [{ t: 2, detail: 'Un seul badge.' }], report: { warnings: ['Deux badges.'] } }),
  ]);
  const onretry = vi.fn();
  const cible = ouvrir(PropositionControle, { proposition, calages: [], verification, onscene: vi.fn(), onretry, clip: clip(1) });
  bouton(cible, 'Appliquer').click();
  await tick();
  expect(appliquer).not.toHaveBeenCalled();
  expect(onretry).not.toHaveBeenCalled();
  expect(cible.querySelector('dialog')).toBeTruthy();

  vi.spyOn(p, 'prochainMoteur', 'get').mockReturnValue('wan');
  p.state.magi = { 1: { texte: 'Mon texte', source: 'x', modifie: true } };
  expect(await verification.preparer(1, 'Un seul badge.')).toContain('Tu as retouché le prompt');
  expect(appliquer).not.toHaveBeenCalled();
  p.state.magi = undefined;
});

test('après un refus, la scène se corrige avant de réessayer : renvoyer le même texte redonnerait la même erreur', async () => {
  p.state.jobs['img:1'] = { st: 'err', err: 'Contenu refusé.' };
  const job = p.producer('scene:1');
  const essai = vi.spyOn(p, 'runOne').mockResolvedValue();
  const cible = ouvrir(ModifierScene, { job });
  bouton(cible, 'Modifier la scène').click();
  await tick();
  const envoyer = () => bouton(cible, 'Enregistrer et réessayer');
  expect(envoyer().disabled).toBe(true);
  const champ = cible.querySelector('textarea.font-mono');
  champ.value = `${job.prompt} Personnage habillé.`;
  champ.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
  envoyer().click();
  await vi.waitFor(() => expect(essai).toHaveBeenCalledExactlyOnceWith('img:1'));
  expect(p.producer('scene:1').prompt).toMatch(/Personnage habillé\.$/);
});

// L’IA propose, le créateur compare : accepter remplace le texte, refuser rend le sien, et rien ne part au service entre les deux.
test('l’IA propose une correction du texte refusé, que le créateur compare avant de l’accepter', async () => {
  p.state.jobs['img:1'] = { st: 'err', err: 'Contenu refusé.' };
  const job = p.producer('scene:1');
  const essai = vi.spyOn(p, 'runOne').mockResolvedValue();
  const avant = job.prompt;
  const demande = vi
    .spyOn(p, 'proposerRetouche')
    .mockImplementation(async (_job, texte) => ({ changements: 'Le personnage est habillé.', texte: `${texte} Personnage habillé.` }));
  const cible = ouvrir(ModifierScene, { job });
  bouton(cible, 'Modifier la scène').click();
  await tick();
  // Une demande vide compterait dans l’abonnement sans rien dire : seule « Propose une correction » s’en passe.
  expect(bouton(cible, `Demander à ${writerName(storyWriter())}`).disabled).toBe(true);
  bouton(cible, 'Propose une correction').click();
  await vi.waitFor(() => expect(cible.textContent).toContain('Le personnage est habillé.'));
  expect(demande.mock.calls[0].slice(1, 3)).toEqual([avant, '']);
  expect(cible.querySelector('ins').textContent).toBe('Personnage habillé.');
  expect(job.prompt).toBe(avant);
  bouton(cible, 'Garder mon texte').click();
  await tick();
  expect(cible.querySelector('ins')).toBeNull();
  expect(job.prompt).toBe(avant);
  bouton(cible, 'Propose une correction').click();
  await vi.waitFor(() => expect(cible.querySelector('ins')).toBeTruthy());
  expect(essai).not.toHaveBeenCalled();
  bouton(cible, 'Enregistrer et réessayer').click();
  await vi.waitFor(() => expect(essai).toHaveBeenCalledExactlyOnceWith('img:1'));
  expect(p.producer('scene:1').prompt).toMatch(/Personnage habillé\.$/);
});

test('la consigne d’une vidéo reçue garde ses répliques : le texte ne suivrait plus la voix', async () => {
  const job = p.producer('video:1');
  p.ready['video:1'] = true;
  const ligne = job.prompt.match(/RÉPLIQUE 1[^"“«]*["“«]\s*([^"”»]+)/)[1];
  expect(await p.modifierConsigne(job, job.prompt, job.prompt.replace(ligne, 'Autre phrase.'))).toBe(false);
  expect(await p.modifierConsigne(job, 'texte périmé', 'autre')).toBe(false);
  expect(await p.modifierConsigne(job, job.prompt, `Plan plus large.\n${job.prompt}`)).toBe(true);
});

test('le rythme ne dérange que s’il change la vidéo, et n’appelle aucune IA avant un clic', async () => {
  const demande = vi.fn(() => () => {});
  const ancienne = window.studio.liaison;
  window.studio.liaison = { demander: demande };
  try {
    const scene = p.pkg.scenes[0];
    const longue = Array.from({ length: 40 }, () => 'mot').join(' ');
    const lignes = [...scene.vid.matchAll(/^RÉPLIQUE/gm)].map((_, i) => (i ? 'Oui, voilà.' : longue));
    expect(await p.editDialogue(1, scene.vid, lignes)).toBe(true);
    const cible = ouvrir(AlerteRythme, {});
    expect(cible.querySelector('[role=group]').textContent).toMatch(/scènes? 1/);
    expect(cible.textContent).toContain('avec ton abonnement');
    expect(cible.querySelector('table, input')).toBeNull();
    expect(demande).not.toHaveBeenCalled();
    // Un film réglé sur « Pauses voulues » avant cette version ne doit pas se voir reprocher ses silences.
    settings.pausedFilms = [p.pkg.id];
    await tick();
    expect(cible.querySelector('[role=group]').textContent).toContain('parle trop vite');
    expect(cible.querySelector('[role=group]').textContent).not.toContain('lentement');
    // Une scène déjà tournée ne se réécrit plus : la proposition ne pourrait pas s’appliquer.
    for (const s of p.pkg.scenes) p.ready[`video:${s.n}`] = true;
    await tick();
    expect(cible.querySelector('[role=group]')).toBeNull();
  } finally {
    window.studio.liaison = ancienne;
    settings.pausedFilms = [];
  }
});
