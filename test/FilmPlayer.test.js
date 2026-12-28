import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FilmPlayer from '../src/components/FilmPlayer.svelte';
import { production } from '../src/lib/production.svelte';
import { fixture, parse } from './load';

test('l’aperçu garde les bandes du film pour une vidéo importée et remplit le cadre avec une prise Grok', async () => {
  // Rogner une vidéo 4:3 dans l’aperçu alors que le film la garde entière ferait juger un autre cadrage.
  const target = document.createElement('div');
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.jobs = [{ id: 'vid:1', kind: 'video', out: 'video:1', n: 1 }];
  production.urls = { 'video:1': 'blob:video' };
  production.ready = { 'video:1': true };
  const app = mount(FilmPlayer, { target, props: { inline: true, selected: 1 } });
  try {
    const video = target.querySelector('video');
    const ajustement = async (videoWidth, videoHeight) => {
      Object.defineProperties(video, {
        videoWidth: { value: videoWidth, configurable: true },
        videoHeight: { value: videoHeight, configurable: true },
      });
      video.dispatchEvent(new Event('loadedmetadata'));
      await tick();
      return video.style.objectFit;
    };
    expect(await ajustement(640, 480)).toBe('contain');
    expect(await ajustement(720, 1264)).toBe('');
  } finally {
    await unmount(app);
  }
});

test('l’aperçu montre le film coupé : il part de la première image gardée et passe à la suite après la dernière', async () => {
  const target = document.createElement('div');
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.jobs = [1, 2, 3].map((n) => ({ id: 'vid:' + n, kind: 'video', out: 'video:' + n, n }));
  // Les scènes 1 et 2 partagent un fichier : la seconde doit repartir de son début, pas de la fin de la première.
  production.urls = { 'video:1': 'blob:a', 'video:2': 'blob:a', 'video:3': 'blob:c' };
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true };
  production.state = { jobs: {}, clipSeconds: { 'video:1': 6, 'video:2': 6, 'video:3': 6 } };
  production.voix = {};
  const jouer = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const app = mount(FilmPlayer, { target, props: { selected: 1 } });
  const video = () => target.querySelector('video');
  const bouton = (nom) =>
    target.querySelector(`button[aria-label="${nom}"]`) ?? [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === nom);
  const avancer = async (temps) => {
    video().currentTime = temps;
    video().dispatchEvent(new Event('timeupdate'));
    await tick();
  };
  try {
    await tick();
    expect(video().currentTime).toBe(0);
    // Les voix arrivent après l’ouverture : la vidéo quitte le blanc du début.
    production.voix = { 'blob:a': [{ start: 1, end: 4 }], 'blob:c': [{ start: 2, end: 5 }] };
    await tick();
    expect(video().currentTime).toBeCloseTo(25 / 30);
    expect(target.textContent).toMatch(/Scène 1 sur 3 .*0:00 \/ 0:10/s);
    bouton('Lire le film').click();
    await tick();
    await avancer(3);
    // Une pause garde la position, sans revenir au début de la partie gardée.
    bouton('Pause').click();
    await tick();
    bouton('Lire le film').click();
    await tick();
    expect(video().currentTime).toBe(3);
    const premiere = video();
    await avancer(131 / 30);
    expect(target.textContent).toMatch(/Scène 2 sur 3 .*0:03/s);
    expect(video()).not.toBe(premiere);
    expect(video().currentTime).toBeCloseTo(25 / 30);
    // Les scènes se choisissent dans la liste, à côté de l’image.
    const scene = (i) => target.querySelectorAll('[aria-label="Scènes du film"] button')[i];
    scene(0).click();
    await tick();
    expect(video().currentTime).toBeCloseTo(25 / 30);
    scene(2).click();
    await tick();
    expect(video().currentTime).toBeCloseTo(55 / 30);
    // Dernière scène : la lecture s’arrête à la fin gardée et le film revient au début.
    await avancer(161 / 30);
    expect(target.textContent).toMatch(/Scène 1 sur 3 .*0:00/s);
    expect(bouton('Lire le film')).toBeTruthy();
    // Case décochée : la prise entière, depuis sa première image.
    production.state.mix = { ...production.mix, couper: false };
    await tick();
    expect(target.textContent).toContain('/ 0:18');
  } finally {
    jouer.mockRestore();
    production.state = { jobs: {} };
    production.voix = {};
    await unmount(app);
  }
});

test('la frise vise un instant du film : la bonne scène s’ouvre à cet endroit, blancs coupés compris', async () => {
  const target = document.createElement('div');
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.jobs = [1, 2, 3].map((n) => ({ id: 'vid:' + n, kind: 'video', out: 'video:' + n, n }));
  production.urls = { 'video:1': 'blob:a', 'video:2': 'blob:a', 'video:3': 'blob:c' };
  production.ready = { 'video:1': true, 'video:2': true, 'video:3': true };
  production.state = { jobs: {}, clipSeconds: { 'video:1': 6, 'video:2': 6, 'video:3': 6 } };
  production.voix = { 'blob:a': [{ start: 1, end: 4 }], 'blob:c': [{ start: 2, end: 5 }] };
  const app = mount(FilmPlayer, { target, props: { selected: 1 } });
  const video = () => target.querySelector('video');
  try {
    await tick();
    const premiere = production.timeline[0].dur;
    app.aller(2);
    await tick();
    expect(app.instant()).toBeCloseTo(2);
    expect(video().currentTime).toBeCloseTo(25 / 30 + 2);
    // Autre scène, même fichier : sans l’instant gardé, elle repartirait de son début.
    app.aller(premiere + 1.5);
    await tick();
    expect(video().dataset.scene).toBe('2');
    expect(app.instant()).toBeCloseTo(premiere + 1.5);
    expect(video().currentTime).toBeCloseTo(25 / 30 + 1.5);
    // L’instant demandé ne sert qu’une fois : revenir à la scène la reprend au début.
    app.aller(0);
    await tick();
    target.querySelectorAll('[aria-label="Scènes du film"] button')[1].click();
    await tick();
    expect(app.instant()).toBeCloseTo(premiere);
  } finally {
    production.state = { jobs: {} };
    production.voix = {};
    await unmount(app);
  }
});

test('l’instant lu reste affiché une seule fois : par le lecteur, ou par la frise quand elle est là', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.jobs = [];
  production.state = { jobs: {} };
  // « Tes vidéos sont prêtes » n’a pas de frise : sans le lecteur, on ne saurait plus où en est le film.
  for (const frise of [false, true]) {
    const target = document.createElement('div');
    const app = mount(FilmPlayer, { target, props: { inline: true, frise, selected: 2 } });
    try {
      await tick();
      expect(/Scène 2 sur 3 · \d+:\d\d \/ \d+:\d\d/.test(target.textContent)).toBe(!frise);
      expect(target.textContent.includes(production.durationSummary)).toBe(!frise);
    } finally {
      await unmount(app);
    }
  }
});

test('le lecteur montre le film dans l’habillage de TikTok, avec la description et le style en cours de réglage', async () => {
  production.pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
  production.jobs = [];
  production.state = { jobs: {}, publication: { description: 'Qui a pris la robe ?', hashtags: [] } };
  const jouer = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const monter = async (props) => {
    const target = document.createElement('div');
    const app = mount(FilmPlayer, { target, props: { inline: true, selected: 1, ...props } });
    await tick();
    return { target, app, fermer: () => unmount(app) };
  };
  try {
    const mix = { ...production.mix, outline: 0.5 };
    const avec = await monter({ frise: true, mix });
    const cadre = avec.target.querySelector('figure');
    expect(cadre.textContent).toContain('Pour toi');
    expect(cadre.textContent).toContain('Qui a pris la robe ?');
    // Ces deux lignes repoussent la légende vers le haut : sans elles, l’aperçu promet une place que TikTok occupe.
    expect(cadre.textContent).toContain('généré par l’IA');
    expect(cadre.textContent).toContain('Rechercher');
    avec.app.aller(production.timeline[0].dur / 2);
    await tick();
    expect(cadre.querySelector('.text-center').style.textShadow).toContain(`${((0.5 * 100) / 288).toFixed(3)}cqh`);
    // Un seul bouton : l’image. Rien ne démarre avant, et le clavier y accède aussi.
    const [lire, ...autres] = avec.target.querySelectorAll('button');
    expect(autres).toEqual([]);
    expect(lire.getAttribute('aria-label')).toBe('Lire le film');
    expect(lire.tabIndex).toBe(0);
    lire.click();
    await tick();
    expect(lire.getAttribute('aria-label')).toBe('Pause');
    await avec.fermer();
    // Sans frise, le film se parcourt quand même, à la souris comme au clavier.
    const sans = await monter();
    const curseur = sans.target.querySelector('input[aria-label="Instant du film"]');
    curseur.value = String(production.timeline[0].dur + 1);
    curseur.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    expect(sans.target.textContent).toContain('Scène 2 sur 3');
    await sans.fermer();
  } finally {
    jouer.mockRestore();
    production.state = { jobs: {} };
  }
});
