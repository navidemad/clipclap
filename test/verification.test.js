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
import Verifications from '../src/components/Verifications.svelte';
import { propositionsVideos } from '../src/lib/controles';
import { corrigerPrompt } from '../src/lib/correction';
import { Dialogues } from '../src/lib/dialogues.svelte';
import { production as p } from '../src/lib/production.svelte';
import { avisArret, avisEcoute, avisGarde, avisValides, avisVideo, estGardee } from '../src/lib/relecture';
import { settings, storyWriter, writerName } from '../src/lib/settings.svelte';
import { cumuler, Verification } from '../src/lib/verification.svelte';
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
  p.conn.gpt = p.conn.claude = 'ok';
});
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  vi.restoreAllMocks();
  p.running = false;
  p.conn.gpt = p.conn.claude = 'unknown';
  p.erreurRelecture = undefined;
});

/** Contrôles simulés : `appels` garde l’ordre, chaque étape retire ce qu’elle a vu. */
function controles({ occupe } = {}) {
  const appels = [];
  // `production.state` est réactif : il porte ici les listes, qu’un test ne peut pas rendre réactives lui-même.
  p.state.essai = { videos: [{ n: 1, url: '/media/1' }], images: [{ out: 'scene:1' }], clips: [clip(1)] };
  p.urls['scene:1'] = '/image/1';
  const visual = {
    error: '',
    results: {},
    get restantes() {
      return p.state.essai.videos;
    },
    stop: vi.fn(),
    passe: vi.fn(async (urls) => {
      appels.push(`videos ${urls}`);
      p.state.essai.videos = [];
    }),
  };
  vi.spyOn(p, 'imagesARelire').mockImplementation(() => p.state.essai.images);
  vi.spyOn(p, 'relireImages').mockImplementation(async (planches, urls) => {
    expect(planches).toBe(false);
    appels.push(`images ${urls}`);
    p.state.essai.images = [];
  });
  vi.spyOn(p.dialogues, 'check').mockImplementation(async (clips) => {
    appels.push(`dialogues ${clips.map((c) => c.n)}`);
    p.state.essai.clips = p.state.essai.clips.map((c) => ({ ...c, dialogue: { heard: 'Reviens !' } }));
  });
  const verification = new Verification(visual, () => p.state.essai.clips, occupe);
  const ouvrirMontage = () =>
    ouvrir(Verifications, {
      verification,
      visual,
      dialogues: p.dialogues,
      onscene: vi.fn(),
      onretry: vi.fn(),
      get clips() {
        return p.state.essai.clips;
      },
    });
  return { appels, visual, verification, ouvrirMontage };
}
const laisser = () => new Promise((ok) => setTimeout(ok, 20));
const TOUT = ['dialogues 1', 'images /image/1', 'videos /media/1'];

test('arriver au montage suffit : l’IA contrôle tout, l’écoute locale d’abord, et ne redemande rien ensuite', async () => {
  const { appels, verification, ouvrirMontage } = controles();
  const cible = ouvrirMontage();
  await vi.waitFor(() => expect(appels).toEqual(TOUT));
  await vi.waitFor(() => expect(cible.textContent).toContain('Rien à vérifier'));
  expect(verification.etape).toBeUndefined();
  // Aucun bouton pour lancer ni pour régler soi-même.
  expect(cible.querySelectorAll('button')).toHaveLength(0);
  await verification.lancer();
  await laisser();
  expect(appels).toHaveLength(3);
});

// Des cartes entières obligeaient à défiler sans savoir combien de scènes restaient.
test('chaque problème tient sur une ligne, un seul est ouvert, et le lecteur suit celui qu’on ouvre', async () => {
  const { visual, verification } = controles();
  verification.couper();
  const clips = [1, 2, 3, 4, 5].map((n) => clip(n, { report: { warnings: [`Coupure ${n}, vers 1,6 s et 4,4 s.`] } }));
  p.state.essai = { videos: [], images: [], clips };
  for (const n of [1, 2, 3]) p.urls[`video:${n}`] = `/media/${n}`;
  const props = {
    verification,
    visual,
    dialogues: p.dialogues,
    clips,
    onscene: vi.fn(),
    onouvrir: vi.fn(),
    onmoment: vi.fn(),
    auto: false,
  };
  const cible = ouvrir(Verifications, props);
  const lignes = () => [...cible.querySelectorAll('li h3 button')];
  const ouvertes = () => lignes().flatMap((l, i) => (l.getAttribute('aria-expanded') === 'true' ? [i + 1] : []));
  expect(lignes()).toHaveLength(5);
  expect(ouvertes()).toEqual([1]);
  // Fermée, une ligne dit déjà ce qui ne va pas.
  expect(lignes()[3].textContent).toContain('Coupure 4');
  lignes()[1].click();
  await tick();
  expect(ouvertes()).toEqual([2]);
  expect(props.onouvrir).toHaveBeenCalledWith(2);
  bouton(cible, 'Voir à 4,4 s').click();
  expect(props.onmoment).toHaveBeenCalledWith(2, 4.4);
  lignes()[1].click();
  await tick();
  expect(ouvertes()).toEqual([]);
  await unmount(app);
  // Le lecteur montre déjà la scène 3 : ouvrir la 1 obligerait à chercher laquelle on regarde.
  expect(ouvrir(Verifications, { ...props, affichee: 3 }).querySelector('[aria-expanded=true]').textContent).toContain('Scène 3');
  await unmount(app);
  // Choisie à l’export, la scène 5 s’ouvre au lieu de la première.
  const depuisExport = ouvrir(Verifications, { ...props, scene: 5 });
  expect(depuisExport.querySelector('[aria-expanded=true]').textContent).toContain('Scène 5');
});

// Une prise déjà reçue peut suffire : ne proposer que « Refaire » faisait payer pour rien.
test('une vidéo signalée se remplace sans payer, et le prix d’une nouvelle se lit avant le clic', async () => {
  const { moteurVideo } = settings;
  settings.moteurVideo = 'wan';
  const { verification } = controles();
  const clips = clip(1, { report: { warnings: ['Deux badges.'] } });
  const [proposition] = propositionsVideos([clips]);
  const cible = ouvrir(PropositionControle, { proposition, calages: [], verification, onscene: vi.fn(), onretry: vi.fn(), clip: clips });
  expect(cible.textContent).toMatch(/coûte environ \d+,\d\d\s\$US/);
  expect(bouton(cible, 'Refaire la scène 1')).toBeTruthy();
  bouton(cible, 'Utiliser une autre vidéo').click();
  await tick();
  const fenetre = [...cible.querySelectorAll('dialog')].find((d) => d.textContent.includes('Utiliser une autre vidéo'));
  expect(fenetre.textContent).toContain('gratuit');
  expect(fenetre.querySelector('input[type=file]').accept).toBe('video/*');
  settings.moteurVideo = moteurVideo;
});

test('une vidéo gênante passe avant une image contrôlée plus tôt, et une carte affichée ne bouge plus', async () => {
  const { visual, ouvrirMontage } = controles();
  vi.spyOn(p, 'avisDe').mockImplementation((j) => (j.out === 'scene:1' ? { verdict: 'refaire', raison: 'Un bras en trop.' } : undefined));
  let finir;
  visual.passe.mockImplementation(async () => {
    await new Promise((ok) => (finir = ok));
    p.state.essai.clips = [clip(1, { dialogue: { heard: 'Reviens !' }, report: { warnings: ['Durée trop courte.'] } })];
    p.state.essai.videos = [];
  });
  const cible = ouvrirMontage();
  await vi.waitFor(() => expect(finir).toBeTruthy());
  const cartes = () => [...cible.querySelectorAll('li h3 .font-semibold')].map((h) => h.textContent);
  // Trois propositions se voient d’abord : une image arrivée la première en prendrait la place.
  expect(cartes()).toEqual([]);
  finir();
  await vi.waitFor(() => expect(cartes()).toEqual(['Scène 1 · Essai', 'Image de départ, scène 1']));
});

test('rien ne part pendant une production, avant l’analyse locale ou chez un compte non relié', async () => {
  const { appels, ouvrirMontage } = controles();
  p.running = true;
  p.conn.gpt = p.conn.claude = 'bad';
  p.state.essai.clips = [clip(1, { report: undefined })];
  const cible = ouvrirMontage();
  await laisser();
  expect(appels).toEqual([]);
  p.running = false;
  await laisser();
  expect(appels).toEqual([]);
  // Une vidéo sans piste sonore n’a rien à écouter.
  p.state.essai.clips = [clip(1), clip(2, { report: { warnings: [], noAudioTrack: true } })];
  // L’écoute reste sur l’ordinateur : elle n’a besoin d’aucun compte.
  await vi.waitFor(() => expect(appels).toEqual(['dialogues 1']));
  await vi.waitFor(() => expect(cible.querySelector('[role=alert]').textContent).toContain('Connecte-le dans Comptes'));
  expect(bouton(cible, 'Réessayer')).toBeTruthy();
  p.conn.gpt = p.conn.claude = 'ok';
  await vi.waitFor(() => expect(appels).toEqual(TOUT));
});

test('une limite d’abonnement n’est jamais réessayée sans clic, même en revenant sur le film', async () => {
  const { appels, visual, ouvrirMontage } = controles();
  const refus = async () => {
    visual.error = 'Scène 1 · Limite atteinte.';
  };
  visual.passe.mockImplementation(refus);
  let cible = ouvrirMontage();
  await vi.waitFor(() => expect(cible.textContent).toContain('Limite atteinte.'));
  expect(cible.textContent).toContain('Vérification incomplète');
  expect(appels).toEqual(TOUT.slice(0, 2));
  await laisser();
  await unmount(app);
  cible = ouvrirMontage();
  await laisser();
  expect(visual.passe).toHaveBeenCalledOnce();
  // La même panne sur deux étapes ne s’écrit qu’une fois.
  p.state.essai.images = [{ out: 'scene:1' }];
  p.relireImages.mockImplementation(async () => {
    p.erreurRelecture = { projet: p.pkg.id, texte: 'Limite atteinte.' };
  });
  bouton(cible, 'Réessayer').click();
  await vi.waitFor(() => expect(visual.passe).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(cible.querySelectorAll('[role=alert]')).toHaveLength(1));
  expect(cible.querySelector('[role=alert]').textContent).toBe('! Limite atteinte.');
  // Une nouvelle vidéo reçue a droit à son contrôle, sans renvoyer celle qui a échoué.
  p.state.essai.videos = [...p.state.essai.videos, { n: 2, url: '/media/2' }];
  await vi.waitFor(() => expect(visual.passe).toHaveBeenLastCalledWith(['/media/2']));
});

test('« Arrêter » tient pour ce film après un redémarrage, et seul un clic reprend', async () => {
  const { appels, verification, ouvrirMontage } = controles();
  const arret = vi.spyOn(p, 'arreterRelecture').mockImplementation(() => {});
  const relire = p.relireImages.getMockImplementation();
  p.relireImages.mockImplementation(async () => verification.arreter());
  const cible = ouvrirMontage();
  await vi.waitFor(() => expect(cible.textContent).toContain('Vérification arrêtée'));
  expect(arret).toHaveBeenCalledOnce();
  expect(appels).toEqual(['dialogues 1']);
  await vi.waitFor(() => expect(records.get(`state${p.pkg.id}`).avis[avisArret.cle].gardee).toBe(true));
  // Un nouvel objet n’a que ce qui est enregistré avec le film, comme après un redémarrage.
  expect(new Verification(verification.visual, () => []).arretee).toBe(true);
  p.relireImages.mockImplementation(relire);
  bouton(cible, 'Reprendre la vérification').click();
  await vi.waitFor(() => expect(appels).toEqual(TOUT));
  await vi.waitFor(() => expect(records.get(`state${p.pkg.id}`).avis[avisArret.cle].gardee).toBeUndefined());
});

test('une production coupe la vérification sans la refuser : elle reprend ensuite ce qui manquait', async () => {
  const { appels, verification } = controles();
  vi.spyOn(p, 'arreterRelecture').mockImplementation(() => {});
  const relire = p.relireImages.getMockImplementation();
  p.relireImages.mockImplementation(async () => {
    p.running = true;
    verification.couper();
  });
  await verification.lancer(true);
  expect(verification.arretee).toBe(false);
  expect(verification.attendue).toBe(false);
  p.running = false;
  p.relireImages.mockImplementation(relire);
  expect(verification.attendue).toBe(true);
  await verification.lancer(true);
  expect(appels).toEqual(TOUT);
});

test('pendant le rendu du MP4, aucun avis ne s’enregistre : le montage refuserait le film modifié', async () => {
  let rendu = true;
  const { appels, verification } = controles({ occupe: () => rendu });
  await verification.lancer();
  expect(appels).toEqual([]);
  rendu = false;
  await verification.lancer();
  expect(appels).toEqual(TOUT);
});

test('une voix déjà écoutée revient avec le film : la réécouter à chaque ouverture ferait attendre pour rien', async () => {
  const speech = { text: 'Reviens !', chunks: [{ text: 'Reviens !', timestamp: [0.2, 1] }], levels: [0.123456, 0] };
  await p.noterAvis('dialogue:1', avisEcoute('/media/1', speech));
  const { avis } = records.get(`state${p.pkg.id}`);
  expect(avisValides(avis)).toBe(true);
  expect(avis['dialogue:1'].ecoute.levels).toEqual([0.1235, 0]);
  const dialogues = new Dialogues();
  dialogues.watch([clip(1)], { '/media/1': { speech: avis['dialogue:1'].ecoute } });
  expect(dialogues.results['/media/1']).toMatchObject({ heard: 'Reviens !', warning: undefined });
  // Le texte prévu a changé : la même écoute suffit à le comparer.
  dialogues.watch([clip(1, { line: 'Va-t’en !' })]);
  expect(dialogues.results['/media/1'].warning).toContain('Dialogue différent');
  for (const ecoute of [{}, { text: 1 }, { text: 'a', levels: ['x'] }, { text: 'a', chunks: [{ text: 'a' }] }])
    expect(avisValides({ 'dialogue:1': { ...avis['dialogue:1'], ecoute } })).toBe(false);
});

test('une deuxième correction s’ajoute à la première : sans elle, le premier défaut reviendrait', () => {
  const premiere = corrigerPrompt('Consigne.', 'Un seul badge.');
  expect(cumuler('Consigne.', 'Un seul badge.')).toBe('Un seul badge.');
  expect(cumuler(premiere, 'Deux mains.')).toBe('Un seul badge. Deux mains.');
  // Le même défaut revient : renvoyer le même texte redonnerait la même vidéo.
  expect(cumuler(premiere, 'Un seul badge.')).not.toBe('Un seul badge.');
  const longue = corrigerPrompt('Consigne.', 'mot '.repeat(160));
  expect(corrigerPrompt('Consigne.', cumuler(longue, 'Deux mains.'))).toContain('Deux mains.');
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

test('refaire une vidéo demande d’abord un accord, et un prompt retouché à la main n’est jamais écrasé', async () => {
  p.ready['video:1'] = true;
  p.urls['video:1'] = '/media/1';
  const { verification } = controles();
  const appliquer = vi.spyOn(p, 'appliquerCorrection').mockResolvedValue(true);
  const [proposition] = propositionsVideos([
    clip(1, { findings: [{ t: 2, detail: 'Un seul badge.' }], report: { warnings: ['Deux badges.'] } }),
  ]);
  const onretry = vi.fn();
  const cible = ouvrir(PropositionControle, { proposition, calages: [], verification, onscene: vi.fn(), onretry, clip: clip(1) });
  expect(cible.textContent).toContain('Ce qui change');
  bouton(cible, 'Refaire la scène 1').click();
  await tick();
  expect(appliquer).not.toHaveBeenCalled();
  expect(onretry).not.toHaveBeenCalled();
  expect(cible.querySelector('dialog')).toBeTruthy();

  vi.spyOn(p, 'prochainMoteur', 'get').mockReturnValue('wan');
  p.state.magi = { 1: { texte: 'Mon texte', source: 'x', modifie: true } };
  expect(await verification.preparer(1, 'Un seul badge.')).toContain('Tu as retouché la consigne vidéo');
  expect(appliquer).not.toHaveBeenCalled();
  p.state.magi = undefined;
  // Réponse incomplète de l’IA : réessayer réécrit le prompt sans empiler deux fois la même correction.
  const ecrire = vi.spyOn(p, 'ecrireMagi').mockResolvedValue();
  vi.spyOn(p, 'magiAJour').mockReturnValue(false);
  expect(await verification.preparer(1, 'Un seul badge.')).toContain('Réessaie');
  expect(await verification.preparer(1, 'Un seul badge.')).toContain('Réessaie');
  expect(ecrire).toHaveBeenCalledTimes(2);
  expect(appliquer).toHaveBeenCalledOnce();
});

test('après un refus, la scène se corrige avant de réessayer : renvoyer le même texte redonnerait la même erreur', async () => {
  p.state.jobs['img:1'] = { st: 'err', err: 'Contenu refusé.' };
  const job = p.producer('scene:1');
  const essai = vi.spyOn(p, 'runOne').mockResolvedValue();
  const cible = ouvrir(ModifierScene, { job });
  bouton(cible, 'Modifier la scène 1').click();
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
  bouton(cible, 'Modifier la scène 1').click();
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
