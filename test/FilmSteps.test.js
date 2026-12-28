import { mount, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FilmSteps from '../src/components/FilmSteps.svelte';
import Onglets from '../src/components/Onglets.svelte';
import {
  createHead,
  etapeAtteinte,
  etapeCounts,
  etapeOf,
  etapes,
  libelleRetour,
  ongletOf,
  ongletOuvert,
  productionStage,
  stages,
  stepCounts,
  stepOf,
  stepPath,
} from '../src/lib/filmSteps';
import { lesImages } from '../src/lib/visuels';

// Cinq étapes dans le bandeau : seules les étapes terminées permettent d’y revenir, et le clic ouvre
// leur dernier onglet. Une étape à venir cliquable ouvrirait un écran sans rien à y faire.
test.each(stages.map((_, i) => i))('à l’onglet %i, seules les étapes terminées permettent de revenir en arrière', async (current) => {
  const target = document.createElement('div');
  const onreview = vi.fn();
  const component = mount(FilmSteps, { target, props: { current, onreview } });
  try {
    const steps = target.querySelectorAll('li');
    const now = etapeOf(current);
    expect(steps).toHaveLength(5);
    expect(target.querySelectorAll('[aria-current=step]')).toHaveLength(1);
    expect(steps[now].getAttribute('aria-current')).toBe('step');
    for (const [e, step] of steps.entries()) {
      if (e < now) {
        expect(step.querySelector('svg')).toBeTruthy();
        step.querySelector('button').click();
        expect(onreview).toHaveBeenLastCalledWith(ongletOf(e, current));
      } else {
        expect(step.querySelector('button, a, svg')).toBeNull();
      }
    }
    expect(onreview).toHaveBeenCalledTimes(now);
  } finally {
    await unmount(component);
  }
});

// Revenir à Personnages ne fait pas perdre la production : Visuels reste atteignable et rouvre
// l’onglet où le travail s’était arrêté, pas les planches déjà finies.
test('en relecture, une étape déjà commencée rouvre son dernier onglet atteint', async () => {
  const target = document.createElement('div');
  const onreview = vi.fn();
  const component = mount(FilmSteps, { target, props: { current: 1, reached: 5, onreview } });
  try {
    const steps = target.querySelectorAll('li');
    steps[2].querySelector('button').click();
    expect(onreview).toHaveBeenLastCalledWith(stepOf('Images'));
    expect(steps[2].querySelector('svg')).toBeNull();
    expect(steps[3].querySelector('button')).toBeNull();
  } finally {
    await unmount(component);
  }
});

// Ouvrir une étape ou un onglet déjà terminé lui retirait sa coche : le libellé rétrécissait et toute la rangée
// glissait sous le pointeur. La coche dit ce qui est fait, pas ce qui est affiché : elle ne dépend pas de l’ouverture.
test.each([
  ['étape', FilmSteps, 'li', [true, true, true, true, false], [0, 1, 5, 7, 8]],
  ['onglet', Onglets, 'nav > *', [true, true, false], [5, 6]],
])('%s : ce qui est terminé garde sa coche une fois ouvert', async (_, composant, sel, attendu, ouverts) => {
  for (const current of [stepOf('Planches'), ...ouverts]) {
    const target = document.createElement('div');
    const component = mount(composant, { target, props: { current, reached: stepOf('Montage'), onreview: vi.fn() } });
    try {
      expect([...target.querySelectorAll(sel)].map((el) => !!el.querySelector('svg'))).toEqual(attendu);
    } finally {
      await unmount(component);
    }
  }
});

// Les onglets gardent chacun l’écran d’une ancienne étape. Un onglet à venir cliquable ouvrirait
// un écran vide ; une étape à un seul onglet n’a pas de sélecteur inutile.
test('les onglets de l’étape ouvrent seulement les onglets atteints', async () => {
  const target = document.createElement('div');
  const onreview = vi.fn();
  let component = mount(Onglets, { target, props: { current: 5, onreview } });
  try {
    expect(target.querySelector('nav').getAttribute('aria-label')).toBe('Onglets : Visuels');
    expect(target.querySelector('[aria-current=step]').textContent).toContain('Images');
    target.querySelector('button').click();
    expect(onreview).toHaveBeenLastCalledWith(stepOf('Planches'));
    await unmount(component);
    component = mount(Onglets, { target, props: { current: 1, onreview } });
    expect([...target.querySelectorAll('nav > *')].map((o) => o.tagName)).toEqual(['SPAN', 'SPAN', 'SPAN']);
    await unmount(component);
    component = mount(Onglets, { target, props: { current: stepOf('Vidéos'), onreview } });
    expect(target.querySelector('nav')).toBeNull();
  } finally {
    await unmount(component);
  }
});

// Regrouper ne doit retirer aucun écran : chaque ancienne étape appartient à une et une seule des cinq.
test('les cinq étapes couvrent tous les onglets, dans l’ordre, sans trou', () => {
  expect(etapes.map((e) => e.name)).toEqual(['Source', 'Histoire', 'Visuels', 'Animation', 'Montage']);
  expect(etapes.flatMap(({ from, to }) => stages.slice(from, to + 1))).toEqual([...stages]);
});

// Le compteur d’une étape dit où en est sa production sans l’ouvrir : Visuels additionne planches et images.
test('le compteur d’une étape additionne ses onglets et ignore ceux sans fichier', () => {
  expect(etapeCounts({ 4: '2/2', 5: '1/3', 7: '0/3' })).toEqual({ 2: '3/5', 3: '0/3' });
  expect(etapeCounts({ 5: '1/3' })).toEqual({ 2: '1/3' });
});

// Le compteur dit où en est la production sans ouvrir l’étape. Un total inventé pour une étape
// sans fichier (film qui réutilise ses planches) annoncerait un travail qui n’existe pas.
test('les compteurs suivent les fichiers prêts et ignorent une étape sans fichier à créer', () => {
  const jobs = [
    { group: 'scene', kind: 'image', out: 'scene:1' },
    { group: 'scene', kind: 'image', out: 'scene:2' },
    { group: 'scene', kind: 'video', out: 'video:1' },
    { group: 'mini', kind: 'image', out: 'mini' },
  ];
  expect(stepCounts(jobs, { 'scene:1': true, mini: true })).toEqual({
    [stepOf('Images')]: '1/2',
    [stepOf('Miniature')]: '1/1',
    [stepOf('Vidéos')]: '0/1',
  });
});

// « Visuels 13/13 » face à « Valider ces 10 images » : la miniature comptait dans le bouton et pas dans la frise.
test('la frise compte ce que le bouton valide, miniature comprise', () => {
  const jobs = [
    { group: 'char', kind: 'image', out: 'char:A' },
    { group: 'scene', kind: 'image', out: 'scene:1' },
    { group: 'scene', kind: 'image', out: 'scene:2' },
    { group: 'mini', kind: 'image', out: 'mini' },
  ];
  const prets = Object.fromEntries(jobs.map((j) => [j.out, true]));
  expect(etapeCounts(stepCounts(jobs, prets))[2]).toBe('4/4');
  expect(etapeCounts(stepCounts(jobs, { ...prets, mini: false }))[2]).toBe('3/4');
  expect(lesImages(jobs)).toBe('les 2 images et la miniature');
});

// « Reprendre la production » laissait craindre un lancement payant : le bouton change seulement d’étape.
test('le bouton de retour nomme l’étape où il mène, pour chaque étape de production', () => {
  const vers = (planches, images, accord, videos) => libelleRetour(productionStage(videos, planches, images, accord), images && !accord);
  expect(vers(false, false, false, false)).toBe('Retour aux planches');
  expect(vers(true, false, false, false)).toBe('Retour aux images');
  expect(vers(true, true, false, false)).toBe('Retour aux images à valider');
  expect(vers(true, true, true, false)).toBe('Retour aux vidéos');
  expect(vers(true, true, true, true)).toBe('Retour au montage');
});

// Le dernier onglet du film ne peut être dépassé par aucun autre : sans règle à part, le montage ne serait jamais fini.
test('un MP4 vérifié coche le montage, un film pas encore exporté non', async () => {
  const coche = async (filmPret) => {
    const target = document.createElement('div');
    const reached = etapeAtteinte(stepOf('Export'), filmPret);
    const component = mount(FilmSteps, { target, props: { current: stepOf('Vidéos'), reached, onreview: vi.fn() } });
    const svg = target.querySelectorAll('li')[4].querySelector('svg');
    await unmount(component);
    return !!svg;
  };
  expect(await coche(false)).toBe(false);
  expect(await coche(true)).toBe(true);
  // Un clic sur Montage rouvre la publication : c’est là que le film créé se regarde.
  expect(ongletOf(4, etapeAtteinte(stepOf('Publication sur TikTok'), true))).toBe(stepOf('Publication sur TikTok'));
  expect(ongletOf(4, stepOf('Montage'))).toBe(stepOf('Montage'));
  // Une vidéo à refaire ramène le film à l’animation, même si l’ancien MP4 existe encore.
  expect(etapeAtteinte(stepOf('Vidéos'), true)).toBe(stepOf('Vidéos'));
});

// La validation des images est un affichage de l’étape Images, pas une étape : le film n’atteint
// les vidéos qu’une fois les images validées, sans traverser une étape vide entre les deux.
test('les images prêtes mais non validées gardent le film à l’étape Images', () => {
  expect(stages).not.toContain('Validation');
  expect(productionStage(false, true, true, false)).toBe(stepOf('Images'));
  expect(productionStage(false, true, false, false)).toBe(stepOf('Images'));
  expect(productionStage(false, true, true, true)).toBe(stepOf('Vidéos'));
  expect(etapeOf(stepOf('Vidéos'))).toBe(etapeOf(stepOf('Images')) + 1);
});

// La miniature se règle à tout moment des visuels, mais n’est jamais le travail en cours : revenir sur
// Visuels rouvre les images, et l’onglet Miniature ne passe pas pour fini tant qu’on n’y est pas allé.
test('l’onglet Miniature s’ouvre dès les planches sans devenir l’onglet de reprise', async () => {
  const miniature = stepOf('Miniature');
  expect(etapeOf(miniature)).toBe(etapeOf(stepOf('Images')));
  expect(ongletOuvert(miniature, stepOf('Planches'))).toBe(true);
  expect(ongletOuvert(miniature, stepOf('Scénario'))).toBe(false);
  expect(ongletOuvert(stepOf('Images'), stepOf('Planches'))).toBe(false);
  expect(ongletOf(etapeOf(miniature), stepOf('Montage'))).toBe(stepOf('Images'));
  const target = document.createElement('div');
  const onreview = vi.fn();
  const component = mount(Onglets, { target, props: { current: stepOf('Planches'), onreview } });
  try {
    const [, images, mini] = target.querySelectorAll('nav > *');
    expect(images.tagName).toBe('SPAN');
    mini.click();
    expect(onreview).toHaveBeenLastCalledWith(miniature);
    expect(mini.querySelector('svg')).toBeNull();
  } finally {
    await unmount(component);
  }
});

// L’en-tête d’étape est la première chose lue en ouvrant un brouillon. Une consigne qui ne suit pas
// l’état réel (demander une validation pendant que l’IA écrit, par exemple) enverrait cliquer dans le vide.
test('l’en-tête de Créer suit ce que le brouillon attend, pas seulement le numéro de l’étape', () => {
  const s = { chat: false, writing: false, concepts: false, resume: false, writer: 'ChatGPT' };
  expect(createHead(2, { ...s, writing: true }).title).toBe('ChatGPT prépare l’adaptation');
  expect(createHead(2, { ...s, chat: true, concepts: true }).title).toBe('Choisis un concept');
  expect(createHead(2, { ...s, chat: true }).title).toBe('Relis l’adaptation');
  expect(createHead(3, { ...s, chat: true, writing: true }).title).toBe('ChatGPT écrit le scénario');
  expect(createHead(3, { ...s, chat: true, resume: true }).title).toBe('Reprends l’import du scénario');
  expect(stepPath(5)).toBe('Visuels · Images');
  expect(stepPath(stepOf('Vidéos'))).toBe('Animation');
});

// Parti d’une idée, il n’y a ni vidéo ni transcription : une consigne qui parle d’adapter une source
// enverrait le créateur chercher un fichier qu’il n’a pas.
test('parti d’une idée, l’en-tête parle de l’histoire et jamais de la source', () => {
  const s = { chat: false, writing: false, concepts: false, resume: false, writer: 'ChatGPT', idea: true };
  expect(createHead(2, { ...s, writing: true }).title).toBe('ChatGPT prépare ton histoire');
  expect(createHead(2, { ...s, chat: true }).title).toBe('Relis ton histoire');
  for (const step of [2, 3]) expect(JSON.stringify(createHead(step, s))).not.toMatch(/source|adaptation|transcription/);
});

// Le film passe à l’export sans attendre la fin du contrôle : une coche ferait croire que tout a été regardé.
test('un onglet dépassé où il reste des scènes à vérifier montre « ! », pas une coche', () => {
  const target = document.createElement('div');
  const props = { current: stepOf('Export'), reached: stepOf('Export'), onreview: vi.fn() };
  let component = mount(Onglets, { target, props });
  const premier = () => target.querySelector('nav > *').textContent;
  expect(premier()).toContain('terminé');
  unmount(component);
  component = mount(Onglets, { target, props: { ...props, aVerifier: stepOf('Montage') } });
  expect(premier()).toContain('À vérifier');
  expect(premier()).not.toContain('terminé');
  unmount(component);
});
