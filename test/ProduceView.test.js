import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import JobActions from '../src/components/JobActions.svelte';
import ProduceView from '../src/components/ProduceView.svelte';
import AlertesFilm from '../src/components/produce/AlertesFilm.svelte';
import Lot from '../src/components/produce/Lot.svelte';
import ProduceStatus from '../src/components/produce/ProduceStatus.svelte';
import SceneAnimation from '../src/components/produce/SceneAnimation.svelte';
import { activity, toastState } from '../src/lib/feedback.svelte';
import { imagesCommencees, stepOf } from '../src/lib/filmSteps';
import { mp4Cree } from '../src/lib/finRendu.svelte';
import { production } from '../src/lib/production.svelte';
import { settings } from '../src/lib/settings.svelte';
import { Verification } from '../src/lib/verification.svelte';
import { VisualReview } from '../src/lib/visual.svelte';
import { filmLong } from './fixtures/film-long.mjs';
import { fixture, parse } from './load';

const head = { path: 'Produire · Planches', title: 'Génère les planches' };

test('le menu ne pose jamais le focus d’ouverture sur l’action qui consomme une génération', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  const job = production.jobs.find((j) => j.id === 'char:MAELLE');
  // Demande partie, sans erreur à expliquer : aucun remède ne précède la relance.
  production.state.jobs[job.id] = { st: 'err', pendingResult: true, request: { id: 'demande' } };
  const target = document.createElement('div');
  const app = mount(JobActions, { target, props: { job, awaitingResult: true } });
  const lignes = [...target.querySelectorAll('[role=menuitem]')].map((ligne) => ligne.textContent);
  expect(lignes.some((ligne) => ligne.includes('Compte pour une génération de plus'))).toBe(true);
  expect(lignes[0]).not.toContain('génération');
  await unmount(app);
  production.state.jobs = {};
});

test('un résultat en attente se récupère sans nouvelle génération ni troisième alerte', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  const id = 'char:MAELLE';
  production.state.jobs[id] = { st: 'err', pendingResult: true, request: { id: 'demande' }, err: 'Délai dépassé' };
  const collect = vi.spyOn(production, 'collectOne').mockResolvedValue();
  const retry = vi.spyOn(production, 'runOne').mockResolvedValue();
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    expect(target.querySelector('[aria-label="À régler"]')).toBeNull();
    expect(target.querySelector('[aria-label="Avancement"]').textContent).toContain('Récupérer l’image · Planche de Maëlle');
    expect(target.textContent).not.toContain('Récupère d’abord le résultat de');
    expect(target.querySelector('#detail').textContent).toContain('On découvre que la robe a disparu.');
    expect(production.pkg.scenes[0].change).toBe('on découvre que la robe a disparu.');
    // Rien n’est à réparer côté fichiers : la carte ne prend pas la place du film.
    expect(target.querySelector('#tFiles')).toBeNull();
    expect(target.querySelector('[aria-label="Scènes"]').textContent).toContain('La Robe Disparue');
    const card = target.querySelector('article');
    expect(card.textContent).toContain('Framboise');
    expect(card.textContent).toContain('À récupérer');
    expect(card.querySelector('a').getAttribute('href')).toBe('#recover-char:MAELLE');
    // Sous une planche, plus de menu : le coût d’une nouvelle demande se lit donc sur la carte, pas dans une infobulle.
    expect(card.querySelector('[role=menu]')).toBeNull();
    expect(card.textContent).toContain('Demander une nouvelle image compte pour une génération de plus.');
    const buttons = [...target.querySelectorAll('button')].filter((b) => b.textContent.includes('Récupérer'));
    expect(buttons).toHaveLength(1);
    expect(buttons.filter((b) => b.classList.contains('bg-drama'))).toHaveLength(1);
    buttons[0].click();
    expect(collect).toHaveBeenCalledWith(id);
    expect(retry).not.toHaveBeenCalled();
    production.state.jobs['char:INES'] = { st: 'err', err: 'Page introuvable' };
    await tick();
    const panel = target.querySelector('details[aria-label="À régler"]');
    expect(panel.open).toBe(true);
    // Même liste repliée, la cause reste avant le geste, comme dans l’arbre accessible.
    panel.open = false;
    const top = target.querySelector('[aria-label="Avancement"]');
    const recover = top.querySelector('[id^="recover-"]');
    expect(recover.closest('.order-first')).toBeNull();
    const cause = [...top.querySelectorAll('[role=status]')].find((s) => s.textContent.includes('Délai dépassé'));
    expect(cause.compareDocumentPosition(recover) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    panel.open = true;
    expect(target.querySelector('[aria-label="Avancement"] [role="status"]').classList.contains('sr-only')).toBe(false);
    expect(panel.querySelector('button[aria-label="Voir · Planche d’Inès"]')).toBeTruthy();
    expect(retry).not.toHaveBeenCalled();
    expect(panel.querySelectorAll('li')).toHaveLength(2);
    // Le bandeau traite déjà cette demande. La ligne garde la navigation et les autres récupérations.
    expect(panel.querySelector('button[aria-label^="Récupérer"]')).toBeNull();
    expect(panel.querySelector('button[aria-label="Voir · Planche de Maëlle"]')).toBeTruthy();
    production.state.jobs['char:INES'] = { st: 'err', pendingResult: true, request: { id: 'autre' } };
    await tick();
    collect.mockClear();
    panel.querySelector('button[aria-label^="Récupérer"]').click();
    expect(collect).toHaveBeenCalledExactlyOnceWith('char:INES');
    production.state.jobs['char:INES'] = { st: 'err', err: 'Page introuvable' };
    expect(panel.querySelector('summary').textContent).toContain('À régler (2)');
    delete production.state.jobs[id];
    await tick();
    const relance = [...target.querySelectorAll('[aria-label="À régler"] button')].find((b) => b.textContent.includes('Réessayer'));
    relance.click();
    expect(retry).toHaveBeenCalledExactlyOnceWith('char:INES');
    delete production.state.jobs['char:INES'];
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
  }
});

test('les vidéos suffisent au montage même si les planches et la miniature sont absentes', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {}, clipSeconds: { 'video:1': 6.04 } };
  production.buildJobs();
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true, 'scene:1': true };
  production.urls = { 'scene:1': 'blob:portrait', 'video:2': 'blob:clip' };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const prepare = vi.spyOn(production, 'creerFilm').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    const action = target.querySelector('#nextStep');
    expect(target.querySelector('#tChars')).toBeNull();
    expect(target.querySelector('[role=progressbar]')).toBeNull();
    expect(target.querySelector('[aria-label="Lecture du montage"]')).toBeTruthy();
    expect(action.textContent).toContain('Passer à l’export');
    const shots = target.querySelectorAll('[aria-label="Scènes"] button');
    expect(shots[0].querySelector('img').classList.contains('object-top')).toBe(true);
    expect(shots[0].textContent).toContain('6,04 s');
    // Une vidéo prête sans mesure connue ne doit pas faire passer une estimation pour une durée reçue.
    expect(target.querySelector('[aria-label="Séquence du film"]').textContent).toContain('Durée prévue : 22 s · Estimée : 22,04 s');
    production.state.clipSeconds = { 'video:1': 6.04, 'video:2': 2, 'video:3': 2 };
    await tick();
    expect(target.querySelector('[aria-label="Séquence du film"]').textContent).toContain('Reçue : 10,04 s');
    expect(shots[0].textContent).toContain('Ma robe');
    expect(shots[1].querySelector('video').getAttribute('src')).toBe('blob:clip');
    expect(target.querySelector('[aria-labelledby="tFilm"]').textContent).not.toContain('À récupérer');
    expect(target.querySelector('#tFeed')).toBeNull();
    shots[1].click();
    await tick();
    expect(target.querySelector('#tScene').textContent).toContain('Scène 2');
    action.click();
    await tick();
    expect(prepare).not.toHaveBeenCalled();
    target.querySelector('#nextStep').click();
    expect(prepare).toHaveBeenCalledOnce();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.urls = {};
    production.state = { jobs: {} };
  }
});

// Revenir sur les vidéos d’un film fini sert à regarder et à retoucher : l’écran demandait encore de les générer,
// et le MP4 ne pouvait pas s’y regarder.
test('de retour sur l’animation d’un film fini, l’écran montre le film au lieu de demander des vidéos', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {}, clipSeconds: { 'video:1': 6, 'video:2': 8, 'video:3': 8 } };
  production.buildJobs();
  production.ready = Object.fromEntries(production.jobs.map((j) => [j.out, true]));
  production.urls = { 'video:1': 'blob:un', 'video:2': 'blob:deux', 'video:3': 'blob:trois' };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const ancien = window.studio.montage;
  const film = { jeton: 'j', relatif: 'Studio/film.mp4', id: 1, taille: 1, mode: 'incrustes' };
  window.studio.montage = { ecouter: () => () => {}, etat: async () => ({ projet: production.pkg.id, film }), gains: async () => [0] };
  const onview = vi.fn();
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview } });
  try {
    await vi.waitFor(() => expect(target.textContent).toContain('Fichier MP4 vérifié'));
    // Un film monté avant le passage en 1080p reste en 720p : l’annoncer en 1080p ferait publier une vidéo hors critère.
    const sonde = target.querySelector('video[hidden]');
    const annoncer = async (largeur, hauteur) => {
      for (const [cle, value] of Object.entries({ videoWidth: largeur, videoHeight: hauteur, duration: 22 }))
        Object.defineProperty(sonde, cle, { value, configurable: true });
      sonde.dispatchEvent(new Event('loadedmetadata'));
      await tick();
      return target.textContent.replace(/\s/g, ' ');
    };
    expect(await annoncer(720, 1280)).toContain('720 × 1 280 · 30 images/s');
    expect(await annoncer(1080, 1920)).toContain('1 080 × 1 920 · 30 images/s');
    // Un film déjà créé s’ouvre là où il se regarde et se publie.
    const ecran = target.querySelector('[aria-label="Publication du film"]');
    // Le MP4 se lit sur place, sans fenêtre, et jamais tout seul.
    const film = ecran.querySelector('figure video');
    expect(film.getAttribute('src')).toBe('/films/j');
    expect(film.autoplay).toBe(false);
    const lire = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    ecran.querySelector('figure button[aria-label="Lire le film"]').click();
    expect(lire).toHaveBeenCalledOnce();
    expect(onview).not.toHaveBeenCalled();
    app.goToStep(stepOf('Vidéos'));
    await tick();
    const etape = target.querySelector('[aria-label="Étape en cours"]');
    // Ces vidéos d’essai sont illisibles : leur analyse, finie ou non à cet instant, les dit prêtes ou à vérifier.
    expect(etape.querySelector('h2').textContent).toMatch(/^(Tes vidéos sont prêtes|3 vidéos reçues · 3 à vérifier)$/);
    expect(target.textContent).not.toMatch(/Génère les vidéos|Tout est prêt/);
    expect(target.querySelector('[role=progressbar]')).toBeNull();
    [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Regarder le film').click();
    expect(onview).toHaveBeenCalledWith('/films/j', true);
    // La vidéo de la scène choisie dans la liste se lit sur place.
    target.querySelectorAll('[aria-label="Liste des scènes"] button')[1].click();
    await tick();
    expect(target.querySelector('#detail video').getAttribute('src')).toBe('blob:deux');
    // Les sous-titres et la musique ne se règlent qu’à un endroit, sur la même scène.
    expect(target.querySelector('#detail [name=start0], #ouvrirMixage')).toBeNull();
    target.querySelector('#nextStep').click();
    await tick();
    expect(target.querySelector('#tScene').textContent).toContain('Scène 2');
    expect(target.querySelector('#detail [name=start0]')).toBeTruthy();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    window.studio.montage = ancien;
    production.ready = {};
    production.urls = {};
    production.state = { jobs: {} };
  }
});

test('le film monté ouvre la publication, qui dit pourquoi une copie s’est arrêtée ; sans MP4, l’onglet reste fermé', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  // Un ancien film dont les scripts avaient été exportés s’ouvre au montage, sans écran de montage manuel.
  production.state = { jobs: {}, exported: 1, exportFolder: 'Films', script: { id: 1, relative: 'Studio/montage.sh' } };
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const ancien = window.studio.montage;
  let suivre;
  const ecouter = (f) => {
    suivre = f;
    return () => {};
  };
  const montage = { ecouter, etat: async () => ({ projet: production.pkg.id }), gains: async () => [0] };
  window.studio.montage = montage;
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    expect(app.current()).toBe(stepOf('Montage'));
    expect(app.reached()).toBe(stepOf('Export'));
    expect(target.textContent).not.toMatch(/montage manuel|montage\.sh/);
    const film = { jeton: 'j', relatif: 'Studio/film.mp4', id: 1, taille: 1, mode: 'incrustes' };
    suivre({ projet: production.pkg.id, film });
    await tick();
    expect(app.reached()).toBe(stepOf('Publication sur TikTok'));
    expect(app.current()).toBe(stepOf('Publication sur TikTok'));
    production.montageError = 'Copie du fichier 2 sur 6 · Disque plein';
    await tick();
    expect(target.querySelector('[role=alert]').textContent).toContain('Disque plein');
    expect(production.currentStatus()).toMatch(/^À régler.*montage/i);
    // Un nouveau rendu raté ne ferme pas l’onglet ouvert : le dernier MP4 reste bon à envoyer.
    suivre({ projet: production.pkg.id, film, erreur: 'FFmpeg s’est arrêté.' });
    await tick();
    expect(app.current()).toBe(stepOf('Publication sur TikTok'));
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    window.studio.montage = ancien;
    production.montageError = '';
    production.ready = {};
    production.state = { jobs: {} };
  }
});

/** Un film entièrement reçu, avec un montage dont le test pousse les états. */
async function suivreRendu(etat = {}) {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.state = { jobs: {}, imagesApproved: true };
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const ancien = window.studio.montage;
  const projet = production.pkg.id;
  let informer;
  const ecouter = (f) => {
    informer = f;
    return () => {};
  };
  window.studio.montage = { ecouter, etat: async () => ({ ...etat, projet }), gains: async () => [0] };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  await vi.waitFor(() => expect(informer).toBeTruthy());
  await tick();
  return {
    app,
    target,
    pousser: async (suite) => {
      informer({ projet, ...suite });
      await tick();
    },
    fin: async () => {
      await unmount(app);
      target.remove();
      vi.restoreAllMocks();
      window.studio.montage = ancien;
      toastState.on = false;
      toastState.text = '';
      production.ready = {};
      production.state = { jobs: {} };
    },
  };
}
const mp4 = (jeton) => ({ jeton, relatif: 'Studio/film.mp4', id: 1, taille: 1, mode: 'incrustes' });

// Ouvrir la publication sans nouveau fichier laisserait croire que le rendu a réussi.
test.each([
  ['premier MP4', { etape: 'x' }, { film: mp4('un') }, true],
  ['MP4 recréé', { etape: 'x', film: mp4('un') }, { film: mp4('deux') }, true],
  ['rendu en cours', { etape: 'x' }, { etape: 'y' }, false],
  ['arrêté sans message, ancien MP4', { etape: 'x', film: mp4('un') }, { film: mp4('un') }, false],
  ['échec après l’écriture du fichier', { etape: 'x', film: mp4('un') }, { erreur: 'Disque plein.', film: mp4('deux') }, false],
  ['film rouvert', undefined, { film: mp4('un') }, false],
])('un MP4 vient d’être créé : %s', (_, avant, apres, attendu) => {
  const projet = 'p';
  expect(mp4Cree(avant && { projet, ...avant }, { projet, ...apres })).toBe(attendu);
  expect(mp4Cree({ projet: 'autre', etape: 'x' }, { projet, ...apres })).toBe(false);
});

// Un MP4 tout juste créé n’attend plus que d’être publié : un écran de plus à franchir faisait chercher la suite.
test('la fin d’un rendu suivi sur Export ouvre la publication, annoncée et sans rien envoyer', async () => {
  const { app, target, pousser, fin } = await suivreRendu();
  try {
    app.goToStep(stepOf('Export'));
    await pousser({ etape: 'Assemblage', progression: 40 });
    expect(app.current()).toBe(stepOf('Export'));
    await pousser({ film: mp4('un') });
    expect(app.current()).toBe(stepOf('Publication sur TikTok'));
    expect(toastState.text).toContain('Ton MP4 est prêt');
    // Le clavier arrive sur le titre : sur « Envoyer vers mon téléphone », une touche Entrée enverrait le film.
    await vi.waitFor(() => expect(document.activeElement.id).toBe('tPublication'));
    // Revenir à l’export d’un film déjà exporté sert à le recréer : rien ne doit renvoyer à la publication.
    app.goToStep(stepOf('Export'));
    await pousser({ film: mp4('un') });
    expect(app.current()).toBe(stepOf('Export'));
    // Un nouveau MP4 repart, lui aussi, vers la publication.
    await pousser({ etape: 'Assemblage', film: mp4('un') });
    expect(app.current()).toBe(stepOf('Export'));
    await pousser({ film: mp4('deux') });
    expect(app.current()).toBe(stepOf('Publication sur TikTok'));
    expect(target.querySelectorAll('figure video')).toHaveLength(1);
  } finally {
    await fin();
  }
});

test('un film exporté plus tôt s’ouvre sur la publication, sans rien annoncer', async () => {
  const { app, fin } = await suivreRendu({ film: mp4('un') });
  try {
    await vi.waitFor(() => expect(app.reached()).toBe(stepOf('Publication sur TikTok')));
    expect(app.current()).toBe(stepOf('Publication sur TikTok'));
    expect(toastState.text).toBe('');
  } finally {
    await fin();
  }
});

test('un rendu raté ou arrêté reste sur Export avec sa cause, même si un ancien MP4 existe', async () => {
  const { app, target, pousser, fin } = await suivreRendu({ film: mp4('un') });
  try {
    app.goToStep(stepOf('Export'));
    await pousser({ etape: 'Assemblage', film: mp4('un') });
    await pousser({ erreur: 'FFmpeg s’est arrêté.', film: mp4('un') });
    expect(app.current()).toBe(stepOf('Export'));
    expect(target.textContent).toContain('FFmpeg s’est arrêté.');
  } finally {
    await fin();
  }
});

test.each([
  ['au montage', (app) => app.goToStep(stepOf('Montage')), stepOf('Montage')],
  ['aux vidéos', (app) => app.goToStep(stepOf('Vidéos')), stepOf('Vidéos')],
  [
    'dans la miniature',
    async (app, target, pousser) => {
      await pousser({ etape: 'Assemblage', film: mp4('un') });
      app.goToStep(stepOf('Publication sur TikTok'));
      await tick();
      [...target.querySelectorAll('button')].find((b) => /Créer une miniature|Modifier la miniature/.test(b.textContent)).click();
    },
    stepOf('Miniature'),
  ],
])('un créateur occupé %s n’est pas déplacé quand le MP4 arrive', async (_, partir, ici) => {
  const { app, target, pousser, fin } = await suivreRendu({ film: mp4('un') });
  try {
    app.goToStep(stepOf('Export'));
    await pousser({ etape: 'Assemblage', film: mp4('un') });
    await partir(app, target, pousser);
    await tick();
    await pousser({ film: mp4('deux') });
    expect(app.current()).toBe(ici);
    expect(toastState.text).toBe('');
  } finally {
    await fin();
  }
});

test('le rappel de copie mène au seul endroit où choisir le dossier et enregistrer les médias', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.ready = {};
  production.state = {
    jobs: { 'vid:2': { st: 'err', pendingResult: true, collectionFailed: true, request: { id: 'demande' } } },
    copyMissing: true,
  };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const save = vi.spyOn(production, 'saveAll').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    const top = target.querySelector('[aria-label="Avancement"]');
    const head = target.querySelector('[aria-label="Étape en cours"]');
    // La région existe avant le message. Une commande de l’encart ne doit pas être annoncée avec lui.
    const notice = target.querySelector('[aria-labelledby="tFiles"] [role=status]');
    expect(notice.textContent.trim()).toBe('');
    await tick();
    expect(notice.textContent).toContain('Copie à terminer');
    expect(notice.querySelector('button')).toBeNull();
    // Le rappel reste dans l’en-tête d’étape ; la file ne porte que ce qui demande un geste sur une tâche.
    expect(head.textContent).toContain('Copie à terminer');
    expect(top.textContent).not.toContain('Copie à terminer');
    expect(target.querySelector('[aria-labelledby="tFiles"]').textContent).toContain('Copie à terminer');
    expect(target.querySelector('[aria-pressed=true][aria-label^="Scène"]').getAttribute('aria-label')).toMatch(/^Scène 2,/);
    expect(target.querySelector('#detail [aria-label^="Ajouter la vidéo"]').textContent).toContain('Ajouter');
    expect(top.querySelector('details').open).toBe(false);
    expect(top.textContent).toContain('autres générations');
    // Seule la nouvelle génération exige la miniature, jamais la récupération.
    expect(top.querySelector('details').textContent).toContain('Miniature TikTok');
    expect(top.querySelector('details button')).toBeTruthy();
    expect(top.textContent).toContain('Image de départ, scène 3');
    expect(top.textContent).toContain('Valider les images');
    expect(top.querySelectorAll('details ol li')).toHaveLength(3);
    expect(production.missingImages(production.jobs.find((j) => j.id === 'vid:2')).map((j) => j.out)).toEqual(
      expect.arrayContaining(['scene:3', 'mini', 'char:MAELLE']),
    );
    expect(top.querySelector('summary').textContent).toMatch(/Refaire cette vidéo.*1 génération/);
    expect(top.textContent).toContain('dans quelques minutes');
    const status = top.querySelector('[role=status]');
    expect(status.textContent).toContain('1 tâche');
    expect(status.compareDocumentPosition(top.querySelector('button')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const files = target.querySelector('[aria-labelledby="tFiles"]');
    expect([...target.querySelectorAll('[role=status]')].filter((el) => el.textContent.includes('Copie à terminer'))).toHaveLength(1);
    expect(head.querySelector('a[href="#tFiles"]').textContent).toContain('Voir les fichiers');
    expect(head.textContent).not.toContain('Changer le dossier');
    const choose = vi.spyOn(production, 'chooseOutDir').mockResolvedValue();
    production.ready['scene:1'] = true;
    await tick();
    const inFiles = [...files.querySelectorAll('button')];
    inFiles.find((b) => b.textContent.includes('Changer le dossier des films')).click();
    expect(choose).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
    const buttons = [...top.querySelectorAll('button')];
    inFiles.find((b) => b.textContent.includes('Copier les images et vidéos')).click();
    expect(save).toHaveBeenCalledOnce();
    expect(top.textContent).not.toContain('Rythme des dialogues');
    // Tant qu’il manque une image, aucune nouvelle vidéo ne doit être proposée.
    expect(buttons.some((b) => b.textContent.includes('Nouvelle vidéo'))).toBe(false);
    expect(top.textContent).toContain('Planche de Maëlle');
    production.state.copyMissing = false;
    await tick();
    expect(top.textContent).not.toContain('Copie à terminer');
    expect(production.state.jobs['vid:2'].request.id).toBe('demande');
  } finally {
    production.ready = {};
    await unmount(app);
    vi.restoreAllMocks();
    production.state = { jobs: {} };
  }
});

test('la première alerte ne doit pas faire passer une analyse en cours pour le bilan final', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  const target = document.createElement('div');
  const app = mount(ProduceStatus, {
    target,
    props: {
      head,
      d1: true,
      d3: true,
      problems: [],
      reviewed: [
        { n: 1, url: 'clip', report: { warnings: ['Durée'] } },
        { n: 2, url: 'suite' },
        { n: 3, url: 'fin' },
      ],
    },
  });
  try {
    expect(target.querySelector('[role=status]').textContent).toContain('Analyse en cours · 1 sur 3');
    expect(target.querySelector('[role=status]').nextElementSibling.textContent).toContain('Analyse en cours · 1 sur 3');
    expect(target.textContent).not.toContain('1 vidéo à vérifier');
  } finally {
    await unmount(app);
  }
});

test('le titre de la première section dit si un geste est attendu, s’il faut patienter ou si la suite peut partir', async () => {
  // Sans cadre autour de la section, son titre est le premier repère en revenant sur le film.
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.buildJobs();
  const title = async (problems) => {
    const target = document.createElement('div');
    const app = mount(ProduceStatus, { target, props: { head, d1: false, d3: false, problems, reviewed: [] } });
    const text = target.querySelector('[aria-label="Étape en cours"] h2').textContent;
    await unmount(app);
    return text;
  };
  try {
    // Rien à régler, rien en cours : le titre est la consigne de l’étape, pas un « Prochaine étape » qui ne dit rien.
    expect(await title([])).toBe('Génère les planches');
    const job = production.jobs[0];
    expect(await title([{ job, state: { st: 'err', err: 'Page introuvable' }, waiting: [] }])).toBe('À faire maintenant');
    production.running = true;
    expect(await title([])).toBe('Suivi de la production');
  } finally {
    production.running = false;
  }
});

test('réparer la scène 9 ne lance pas les douze images du lot', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(filmLong(fixture('conforme'))));
  production.state = { jobs: { 'img:9': { st: 'err', err: 'Image non reçue.' } } };
  production.buildJobs();
  production.ready = { 'char:MAELLE': true, 'char:INES': true };
  const one = vi.spyOn(production, 'runOne').mockResolvedValue();
  const batch = vi.spyOn(production, 'runStep').mockResolvedValue();
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    const top = target.querySelector('[aria-label="Avancement"]');
    const retry = [...top.querySelectorAll('[aria-label="À régler"] button')].find((b) => b.textContent.includes('Réessayer'));
    expect(retry.textContent).toContain('Réessayer l’image 9');
    retry.click();
    expect(one).toHaveBeenCalledExactlyOnceWith('img:9');
    expect(batch).not.toHaveBeenCalled();
    // Le remède vit dans la file, la suite du lot dans l’en-tête d’étape : deux gestes distincts.
    const head = target.querySelector('[aria-label="Étape en cours"]');
    expect(top.querySelector('#nextStep')).toBeNull();
    const group = head.querySelector('#nextStep');
    expect(group.textContent).toMatch(/^\s*Générer 12 images\s*$/);
    expect(head.querySelector('#stepRetry').textContent).toContain('12 générations sur ChatGPT');
    group.click();
    expect(batch).not.toHaveBeenCalled();
    const dialog = head.querySelector('dialog[open]');
    expect(dialog.textContent).toContain('12 générations sur ChatGPT');
    dialog.querySelector('button').click();
    expect(batch).not.toHaveBeenCalled();
    group.click();
    const confirmer = [...head.querySelectorAll('dialog[open] button')].find((b) => b.textContent.includes('Confirmer les 12 générations'));
    confirmer.click();
    expect(batch).toHaveBeenCalledExactlyOnceWith(2, undefined, false);
    expect(one).toHaveBeenCalledOnce();
    production.ready = { ...production.ready, mini: true, 'scene:2': true };
    await tick();
    expect(group.textContent.trim()).toBe('Générer 11 images');
    expect(head.querySelector('#stepRetry').textContent).toContain('11 générations sur ChatGPT');
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

// Relancer tout le lot en tête de page renvoyait la scène refusée telle quelle, avant que sa cause soit lue.
test('à l’étape Animation, la suite du lot se propose sous la scène à régler, plus en tête de page', async () => {
  filmAnime();
  production.state.jobs = { 'vid:2': { st: 'err', err: 'Contenu refusé.' } };
  const batch = vi.spyOn(production, 'runStep').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    await tick();
    expect(target.querySelectorAll('#nextStep')).toHaveLength(1);
    expect(target.querySelector('[aria-label="Étape en cours"] #nextStep, [aria-label="Étape en cours"] #stepRetry')).toBeNull();
    const aRegler = target.querySelector('details[aria-label="À régler"]');
    const suite = aRegler.querySelector('#nextStep');
    expect(aRegler.querySelector('li').compareDocumentPosition(suite) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aRegler.querySelector('#stepRetry').textContent).toContain('relance aussi « Vidéo, scène 2 »');
    // Même confirmation qu’avant : aucun envoi sans second accord.
    suite.click();
    expect(batch).not.toHaveBeenCalled();
    expect(target.querySelector('[aria-label="Étape en cours"] dialog[open]')).toBeTruthy();
    production.state.jobs = {};
    await tick();
    expect(target.querySelector('[aria-label="Étape en cours"] #nextStep')).toBeTruthy();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

test('un essai attend les images validées et sa confirmation ne commande que la figure', async () => {
  production.pkg = parse.previewPackage(fixture('realisation')).pkg;
  production.state = { jobs: {} };
  production.buildJobs();
  production.ready = Object.fromEntries(production.jobs.filter((j) => j.kind === 'image').map((j) => [j.out, true]));
  const one = vi.spyOn(production, 'runOne').mockResolvedValue();
  const batch = vi.spyOn(production, 'runStep').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(ProduceStatus, {
    target,
    props: {
      head,
      d1: true,
      d3: false,
      problems: [],
      reviewed: [],
      onview: vi.fn(),
      onshow: vi.fn(),
      onselect: vi.fn(),
    },
  });
  const essai = () => [...target.querySelectorAll('button')].find((b) => b.textContent.includes('Tester la scène 2'));
  try {
    await tick();
    expect(essai()).toBeUndefined();
    production.state.imagesApproved = true;
    await tick();
    essai().click();
    expect(one).not.toHaveBeenCalled();
    target.querySelector('dialog[open]').querySelectorAll('button')[2].click();
    expect(one).toHaveBeenCalledExactlyOnceWith('vid:2');
    expect(batch).not.toHaveBeenCalled();
    production.ready['video:2'] = true;
    await tick();
    expect(essai()).toBeUndefined();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

test('le bilan d’une production passée est réglé une fois la scène corrigée, une autre erreur reste à lire', async () => {
  // Sans cela, « Vidéo, scène 2 : à corriger » reste en rouge sur un film fini.
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: { 'vid:2': { st: 'err', err: 'Refus' } } };
  production.buildJobs();
  production.ready = {};
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const filmId = production.pkg.id;
  activity.entries = [
    { at: 2, text: 'Vidéo, scène 2 : à corriger', error: true, bilan: true, filmId },
    { at: 1, text: 'Copie impossible', error: true, filmId },
  ];
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn(), title: 'La Robe Volée' } });
  try {
    await tick();
    const file = target.querySelector('[aria-label="Avancement"]');
    expect(file.textContent).toContain('2 erreurs non lues');
    production.state.jobs['vid:2'] = { st: 'done' };
    production.ready = { 'video:2': true };
    await tick();
    expect(file.textContent).toContain('1 erreur non lue');
    const lignes = [...file.querySelectorAll('#fileCorps li')].map((l) => l.textContent.replace(/\s+/g, ' '));
    expect(lignes[0]).toContain('Réglé');
    expect(lignes[1]).toContain('Échec');
  } finally {
    await unmount(app);
    activity.entries = [];
    vi.restoreAllMocks();
  }
});

test('au repos, la file tient sur une ligne et s’ouvre sur place : les erreurs non lues restent visibles même anciennes', async () => {
  // Une erreur poussée hors des étapes récentes par une longue production passerait inaperçue.
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.buildJobs();
  production.ready = {};
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const filmId = production.pkg.id;
  const recus = Array.from({ length: 12 }, (_, i) => ({ at: 100 - i, text: `Fichier ${i + 1} reçu`, filmId }));
  activity.entries = [
    ...recus,
    { at: 1, text: 'Vidéo refusée', error: true, filmId },
    { at: 0, text: 'Autre film', error: true, filmId: 'x' },
  ];
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn(), title: 'La Robe Volée' } });
  try {
    await tick();
    const file = target.querySelector('[aria-label="Avancement"]');
    expect(file.textContent).toContain('Aucune tâche en cours');
    const boutons = () => [...file.querySelectorAll('button')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
    const corps = file.querySelector('#fileCorps');
    expect(corps.hidden).toBe(true);
    expect(boutons()).toEqual(['Déplier la file · 1 erreur non lue']);
    file.querySelector('button').click();
    await tick();
    expect(corps.hidden).toBe(false);
    expect(boutons()).toEqual(['Replier la file']);
    expect(corps.querySelectorAll('li')).toHaveLength(9);
    expect(corps.textContent).toContain('Vidéo refusée');
    expect(corps.textContent).not.toContain('Autre film');
    file.querySelector('button').click();
    await tick();
    expect(boutons()).toEqual(['Déplier la file']);
    expect(corps.textContent).not.toContain('Vidéo refusée');
  } finally {
    await unmount(app);
    activity.entries = [];
    vi.restoreAllMocks();
  }
});

// La file reste sous les pages Source et Histoire : sans ce retour, « Voir la scène » viserait un inspecteur absent et ne ferait rien.
test.each([
  ['la source', 0],
  ['l’histoire', 3],
])('voir une scène à régler depuis %s quitte la lecture et montre cette scène', async (_, etape) => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.state.jobs = { 'img:3': { st: 'err', err: 'Compte ChatGPT déconnecté.' } };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    app.goToStep(etape);
    await tick();
    expect(app.current()).toBe(etape);
    // Une page de lecture n’a pas d’autre partie : la ligne ne porte que son nom.
    expect(app.onglets()).toHaveLength(1);
    expect(target.querySelector('#detail')).toBeNull();
    target.querySelector('details[aria-label="À régler"] button[aria-label^="Voir"]').click();
    await tick();
    expect(target.querySelector('#detail').getAttribute('aria-label')).toBe('Inspecteur de la scène 3');
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.state = { jobs: {} };
  }
});

function filmAnime() {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {}, imagesApproved: true };
  production.buildJobs();
  production.ready = Object.fromEntries(production.jobs.filter((j) => j.kind === 'image').map((j) => [j.out, true]));
  vi.spyOn(production, 'absent').mockResolvedValue([]);
}

// L’IA règle le son, les raccords et les sous-titres : le créateur vient ici générer et regarder ses vidéos.
test('l’étape Animation ne montre que les vidéos, sauf une copie de fichiers à terminer, réparable sur place', async () => {
  filmAnime();
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    expect(app.current()).toBe(stepOf('Vidéos'));
    expect(target.querySelector('#nextStep').textContent).toMatch(/vidéos/);
    // On vient juger des vidéos : leurs actions sont des boutons. L’image, déjà validée, garde les siennes dans son menu.
    const detail = target.querySelector('#detail');
    const actions = (nom, quoi) =>
      [...detail.querySelectorAll(`[aria-label="${nom} de la scène 1"] ${quoi}`)].map((b) => b.textContent.trim());
    expect(detail.querySelector('[aria-label="Vidéo de la scène 1"] [role=menu]')).toBeNull();
    expect(actions('Vidéo', 'button')).toEqual(expect.arrayContaining(['Générer', 'Ajouter un fichier']));
    const image = actions('Image', '[role=menuitem]');
    for (const action of ['Comparer une variante', 'Copier la consigne', 'Remplacer par un fichier', 'Corriger avec l’IA'])
      expect(image).toContain(action);
    expect(target.textContent).not.toMatch(/Raccords du scénario|Rythme des dialogues|Sous-titres et coupe|Planches des personnages/);
    expect(target.querySelector('#tFiles, #tChars, [aria-label="Vidéos signalées"]')).toBeNull();
    production.state.copyMissing = true;
    await tick();
    // Le lien de l’en-tête doit mener à un encart présent, avec de quoi terminer la copie.
    expect(target.querySelector('a[href="#tFiles"]')).toBeTruthy();
    const fichiers = target.querySelector('[aria-labelledby="tFiles"]');
    expect(fichiers.textContent).toMatch(/Changer le dossier des films.*Copier les images et vidéos/s);
    production.state.copyMissing = false;
    await tick();
    expect(target.querySelector('#tFiles')).toBeNull();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

// La vidéo occupe la hauteur de l’écran : l’image de départ se compare à la même place, sans jouer dessous.
test('l’image de départ se montre à la place de la vidéo, et chaque scène dit où en est la sienne', async () => {
  filmAnime();
  production.ready['video:1'] = true;
  production.urls = { 'video:1': 'blob:un', 'scene:1': 'blob:image', 'scene:2': 'blob:deux' };
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  const segment = (nom) => [...target.querySelectorAll('#detail button[aria-pressed]')].find((b) => b.textContent.trim() === nom);
  const liste = () => [...target.querySelectorAll('[aria-label="Liste des scènes"] button')];
  try {
    await tick();
    expect(target.querySelector('#detail video').closest('[hidden]')).toBeNull();
    segment('Image de départ').click();
    await tick();
    expect(pause).toHaveBeenCalled();
    expect(target.querySelector('#detail video').closest('[hidden]')).toBeTruthy();
    expect(target.querySelector('#detail img[alt="Image de départ de la scène 1"]').getAttribute('src')).toBe('blob:image');
    expect(liste().map((b) => b.querySelector('.badge').textContent.trim())).toEqual(['Prête', 'À faire', 'À faire']);
    // La liste est verticale : la flèche du bas mène à la scène suivante, et le lecteur revient sur la vidéo.
    liste()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    await tick();
    expect(target.querySelector('#tScene').textContent).toContain('Scène 2');
    expect(document.activeElement).toBe(liste()[1]);
    expect(segment('Vidéo').getAttribute('aria-pressed')).toBe('true');
    expect(target.querySelector('#detail').textContent).toContain('Vidéo à faire');
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.ready = {};
    production.urls = {};
    production.state = { jobs: {} };
  }
});

// La file dépliée prenait un tiers de l’écran pendant toute une production, alors que rien n’attendait le créateur.
test('une production sans accroc tient sur une ligne ; une tâche à régler rouvre la file', async () => {
  filmAnime();
  production.running = true;
  production.progress = { 'vid:1': { id: 'vid:1', title: 'Scène 1 sur 3 · Vidéo', stage: 'Demande envoyée', since: Date.now() - 65000 } };
  const pause = vi.spyOn(production, 'pauseAfter').mockImplementation(() => {});
  const arret = vi.spyOn(production, 'stopAll').mockImplementation(() => {});
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  const file = target.querySelector('[aria-label="Avancement"]');
  const bouton = (nom) => [...file.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(nom));
  try {
    await tick();
    const corps = file.querySelector('#fileCorps');
    expect(corps.hidden).toBe(true);
    expect(file.textContent).toMatch(/Scène 1 sur 3 · Vidéo.*1 min 0\d s/s);
    // Avant de cliquer, le créateur lit ce que chaque arrêt lui coûte.
    expect(bouton('Arrêter après cette tâche').textContent).toContain('la suite ne part pas');
    expect(bouton('Arrêter tout de suite').textContent).toContain('Une vidéo déjà envoyée reste payée');
    bouton('Arrêter après cette tâche').click();
    expect(pause).toHaveBeenCalledOnce();
    expect(arret).not.toHaveBeenCalled();
    bouton('Détails').click();
    await tick();
    expect(corps.hidden).toBe(false);
    bouton('Masquer les détails').click();
    await tick();
    expect(corps.hidden).toBe(true);
    // Une scène refusée pendant que les autres continuent ne doit pas attendre qu’on rouvre les détails.
    production.state.jobs['vid:2'] = { st: 'err', err: 'Refus' };
    await tick();
    expect(corps.hidden).toBe(false);
    expect(file.querySelector('[aria-label="À régler"]').textContent).toContain('scène 2');
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.running = false;
    production.progress = {};
    production.ready = {};
    production.state = { jobs: {} };
  }
});

// « Qualité à vérifier » ne disait pas quoi faire. L’alerte montre le passage et attend une réponse, sans rien payer d’elle-même.
test('une vidéo signalée se revoit au bon moment, puis se garde ou se refait', async () => {
  filmAnime();
  production.ready['video:1'] = true;
  production.urls = { 'video:1': 'blob:un' };
  const noter = vi.spyOn(production, 'noterAvis').mockResolvedValue();
  const lire = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const onretry = vi.fn();
  const clip = {
    n: 1,
    title: 'Essai',
    url: 'blob:un',
    line: '',
    expected: 6,
    report: { warnings: ['L’image change d’un coup vers 4,4 s. Vérifie le décor.'] },
  };
  const verification = new Verification(new VisualReview(), () => [clip]);
  const target = document.createElement('div');
  const props = { scene: production.timeline[0], clip, late: false, verification, onretry, onview: vi.fn() };
  const app = mount(SceneAnimation, { target, props });
  const bouton = (nom) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(nom));
  try {
    await tick();
    bouton('Voir le passage à 4,4 s').click();
    expect(lire).toHaveBeenCalledOnce();
    expect(target.querySelector('video').currentTime).toBeCloseTo(3.4);
    bouton('Refaire la vidéo').click();
    expect(onretry).not.toHaveBeenCalled();
    bouton('C’est bon').click();
    expect(noter).toHaveBeenCalledExactlyOnceWith('video:1', expect.objectContaining({ source: 'blob:un', gardee: true }));
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.urls = {};
    production.state = { jobs: {} };
  }
});

test('le prix de chaque essai s’affiche à l’ouverture, sans rien commander', async () => {
  filmAnime();
  settings.moteurVideo = 'wan';
  // Deux durées à chiffrer : la scène difficile est indépendante et les prompts sont déjà écrits.
  production.pkg.scenes[2].cont = 'NOUVEAU DÉCOR';
  vi.spyOn(production, 'magiAJour').mockReturnValue(true);
  const ancien = window.studio.higgsfield;
  window.studio.higgsfield = { estimer: vi.fn(async (duree) => ({ usd: duree / 10 })) };
  const one = vi.spyOn(production, 'runOne').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(Lot, { target, props: { proposer: true, counts: false, onview: vi.fn(), onshow: vi.fn(), onselect: vi.fn() } });
  try {
    await tick();
    expect(window.studio.higgsfield.estimer).not.toHaveBeenCalled();
    const volet = target.querySelector('details');
    volet.open = true;
    volet.dispatchEvent(new Event('toggle'));
    await vi.waitFor(() => expect(target.textContent).toMatch(/6 s · 0,60\s\$US avec Happy Wan/));
    expect(target.textContent).toMatch(/10 s · 1,00\s\$US avec Happy Wan/);
    expect(one).not.toHaveBeenCalled();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    window.studio.higgsfield = ancien;
    settings.moteurVideo = 'grok';
    production.ready = {};
    production.state = { jobs: {} };
  }
});

test('une vidéo signalée ouvre un encart qui ne disparaît pas sous les yeux une fois l’alerte levée', async () => {
  const clip = (warnings) => [{ n: 1, title: 'Essai', url: 'clip', report: { warnings } }];
  // `production.state` est réactif : il porte ici les clips, qu’un test ne peut pas rendre réactifs lui-même.
  production.state = { jobs: {}, essai: clip([]) };
  const visual = new VisualReview();
  const props = {
    onscene: vi.fn(),
    visual,
    dialogues: production.dialogues,
    verification: new Verification(visual, () => production.state.essai),
    get clips() {
      return production.state.essai;
    },
  };
  const target = document.createElement('div');
  const app = mount(AlertesFilm, { target, props });
  try {
    await tick();
    expect(target.querySelector('section')).toBeNull();
    production.state.essai = clip(['Écran noir']);
    await tick();
    expect(target.textContent).toContain('1 point à voir');
    production.state.essai = clip([]);
    await tick();
    expect(target.querySelector('section')).toBeTruthy();
    expect(target.textContent).not.toContain('1 point à voir');
  } finally {
    await unmount(app);
    production.state = { jobs: {} };
  }
});

// Le créateur juge ses planches avant d’en tirer toutes ses images : l’app ne doit pas les lui retirer des yeux dès la dernière reçue.
test('les planches prêtes restent à l’écran jusqu’au clic qui ouvre les images', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.state = { jobs: {} };
  production.ready = { 'char:MAELLE': true };
  production.buildJobs();
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const lancer = vi.spyOn(production, 'runStep').mockResolvedValue();
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    production.ready = { 'char:MAELLE': true, 'char:INES': true };
    await tick();
    expect(app.current()).toBe(stepOf('Planches'));
    // Images est déjà ouvert dans les onglets : rien n’oblige à passer par le bouton.
    expect(app.reached()).toBe(stepOf('Images'));
    // Une planche se juge face à ce que le personnage devait être.
    expect(target.querySelector('#job-char\\:MAELLE').textContent).toContain('Framboise');
    const principales = [...target.querySelectorAll('button.bg-drama')].filter((b) => !b.closest('dialog'));
    expect(principales.map((b) => b.textContent.trim())).toEqual(['Passer aux images']);
    // Régler la miniature entre-temps ne ramène pas de force ailleurs.
    app.goToStep(stepOf('Miniature'));
    await tick();
    expect(app.current()).toBe(stepOf('Miniature'));
    app.goToStep(stepOf('Planches'));
    await tick();
    [...target.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Retour aux images') || b.textContent.includes('Passer aux images'))
      .click();
    await tick();
    expect(app.current()).toBe(stepOf('Images'));
    expect(lancer).not.toHaveBeenCalled();
    // Une image lancée puis annulée laisse le créateur où il travaille.
    production.state.jobs = { 'img:1': { st: 'run' } };
    await tick();
    production.state.jobs = {};
    await tick();
    expect(app.current()).toBe(stepOf('Images'));
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

// Les miniatures partaient avec les images : le film restait bloqué sur une étape que le créateur croyait finie.
test('les images finies mènent aux miniatures par un clic, qui n’en lance aucune, puis à l’accord sans revenir en arrière', async () => {
  const idees = 'la clé brisée.\nAffiche 1 : Clé géante.\nAffiche 2 : Serrure en larmes.\nAffiche 3 : Pluie de clés.\n';
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('miniature').replace('la clé brisée.\n', idees)));
  production.state = { jobs: {} };
  production.ready = {};
  production.buildJobs();
  const recevoir = (f) => {
    const recus = production.jobs.filter(f).map((j) => [j.out, true]);
    production.ready = { ...production.ready, ...Object.fromEntries(recus) };
  };
  recevoir((j) => j.kind === 'image' && j.group !== 'mini');
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const lot = vi.spyOn(production, 'runStep').mockResolvedValue();
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  const principales = () => [...target.querySelectorAll('button.bg-drama')].filter((b) => !b.closest('dialog'));
  const noms = () => principales().map((b) => b.textContent.trim());
  try {
    await tick();
    expect(app.current()).toBe(stepOf('Images'));
    expect(app.onglets().find((o) => o.nom === 'Images').fait).toBe(true);
    expect(noms()).toEqual(['Passer aux miniatures']);
    principales()[0].click();
    await tick();
    expect(app.current()).toBe(stepOf('Miniature'));
    expect(lot).not.toHaveBeenCalled();
    expect(noms()).toEqual(['Générer 3 miniatures au choix']);
    principales()[0].click();
    await vi.waitFor(() => expect(target.querySelector('dialog[open]')).toBeTruthy());
    expect(lot).not.toHaveBeenCalled();
    [...target.querySelectorAll('dialog[open] button')].find((b) => b.textContent.includes('Confirmer les 3 générations')).click();
    expect(lot).toHaveBeenCalledExactlyOnceWith(4, undefined, false);
    // Trois affiches reçues : il faut en choisir une, l’accord attend.
    recevoir((j) => j.group === 'mini');
    await tick();
    expect(noms()).toEqual([]);
    production.state.miniature = 2;
    production.buildJobs();
    await tick();
    expect(noms()).toEqual(['Valider les images']);
    vi.spyOn(production, 'approveImages').mockImplementation(async () => {
      production.state.imagesApproved = true;
    });
    principales()[0].click();
    const revue = target.querySelector('#imageReview');
    expect(revue.open).toBe(true);
    revue.querySelector('button.bg-drama').click();
    await vi.waitFor(() => expect(app.current()).toBe(stepOf('Vidéos')));
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

// « Prête » en haut et « À refaire » en bas de la même carte : le créateur ne savait plus quoi croire.
test('l’avis de la relecture remplace « Prête » sur la planche, sauf pendant une nouvelle génération', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.ready = { 'char:MAELLE': true, 'char:INES': true };
  production.urls = { 'char:MAELLE': '/media/m', 'char:INES': '/media/i' };
  production.state = {
    jobs: {},
    avis: { 'char:MAELLE': { source: '/media/m', verdict: 'refaire', raison: 'Peau abîmée.', correction: 'Une framboise lisse.' } },
  };
  production.buildJobs();
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  const etiquettes = (id) => [...target.querySelectorAll(`#job-char\\:${id} .badge`)].map((b) => b.textContent.trim());
  try {
    await tick();
    expect(etiquettes('MAELLE')).toEqual(['À refaire']);
    expect(etiquettes('INES')).toEqual(['Prête']);
    expect(target.querySelector('#job-char\\:MAELLE').textContent).toContain('Peau abîmée.');
    production.state.jobs['char:MAELLE'] = { st: 'run' };
    await tick();
    // L’avis porte sur l’image encore affichée : il reste lisible, sans cacher que la suivante arrive.
    expect(etiquettes('MAELLE')).toEqual(['ChatGPT génère', 'À refaire']);
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    production.ready = {};
    production.urls = {};
    production.state = { jobs: {} };
  }
});

test('un film rouvert s’ouvre sur ses planches tant qu’aucune image n’est commencée, puis sur ses images', () => {
  const jobs = [
    { id: 'char:A', group: 'char', out: 'char:A' },
    { id: 'img:1', group: 'scene', out: 'scene:1' },
    { id: 'mini', group: 'mini', out: 'mini' },
  ];
  expect(imagesCommencees(jobs, { 'char:A': true }, { 'char:A': { st: 'done' } })).toBe(false);
  expect(imagesCommencees(jobs, { 'char:A': true, 'scene:1': true }, {})).toBe(true);
  // Un échec se règle à l’étape Images : l’app doit y mener.
  expect(imagesCommencees(jobs, { 'char:A': true }, { 'img:1': { st: 'err' } })).toBe(true);
});

// Répétées sous la frise, les planches et les fichiers éloignaient les images que l’on vient faire ici.
test('l’onglet Images ne répète ni les planches ni les fichiers', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.buildJobs();
  production.ready = { 'char:MAELLE': true, 'char:INES': true, 'scene:1': true };
  production.state = { jobs: {} };
  vi.spyOn(production, 'absent').mockResolvedValue([]);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    expect(app.current()).toBe(stepOf('Images'));
    expect(target.querySelector('#tFilm')).toBeTruthy();
    expect(target.querySelector('#tChars, #tFiles')).toBeNull();
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});

// Les planches ne sont plus sous le film : Visuels est le seul endroit où en refaire une.
test('à partir d’Animation, une planche se refait depuis Visuels, et une planche à récupérer y ramène', async () => {
  filmAnime();
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ProduceView, { target, props: { onview: vi.fn() } });
  try {
    await tick();
    app.goToStep(stepOf('Planches'));
    await tick();
    [...target.querySelectorAll('[aria-labelledby="tChars"] button')].find((b) => b.textContent.includes('Inès')).click();
    await tick();
    expect(target.querySelector('#job-char\\:INES #action-char\\:INES').textContent.trim()).toBe('Refaire');
    app.goToStep(stepOf('Vidéos'));
    production.state.jobs = { 'char:INES': { st: 'err', pendingResult: true, request: { id: 'demande' } } };
    await tick();
    // Sans planche sûre, aucune vidéo ne part : l’écran revient aux visuels.
    expect(app.current()).toBe(stepOf('Images'));
    expect(target.querySelector('#job-char\\:INES')).toBeNull();
    expect(target.querySelector('[aria-label="Avancement"]').textContent).toContain('Récupérer l’image · Planche d');
    // La demande à récupérer passe en tête de file ; la suivante garde sa ligne, avec « Voir ».
    production.state.jobs['char:MAELLE'] = { st: 'err', pendingResult: true, request: { id: 'autre' } };
    await tick();
    target.querySelector('button[aria-label^="Voir · Planche"]').click();
    await tick();
    expect(app.current()).toBe(stepOf('Planches'));
    expect(target.querySelector('#job-char\\:INES').textContent).toContain('À récupérer');
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    production.ready = {};
    production.state = { jobs: {} };
  }
});
