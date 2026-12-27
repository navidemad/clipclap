import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import FriseTemps from '../src/components/FriseTemps.svelte';
import { debuts, echelle, graduations, positionA } from '../src/lib/frise';

test('le film remplit la largeur, sans étirer une scène seule ni écraser la plus courte', () => {
  expect(echelle([10, 10], 1000)).toBe(50);
  // Une scène de 4 s sur un grand écran : une vignette de 1 600 px ne montrerait rien de plus.
  expect(echelle([4], 1600) * 4).toBe(640);
  // Sous 108 px, le numéro et la durée ne se lisent plus : la frise défile.
  expect(echelle([2, 60], 1000) * 2).toBe(108);
  // Un extrait d’une demi-seconde ne doit pas étaler une minute de film sur 12 000 px.
  expect(echelle([0.5, 60], 1000)).toBe(54);
  expect(echelle([], 1000)).toBeGreaterThan(0);
});

test('un clic tombe dans la scène affichée sous le pointeur, bords compris', () => {
  const durees = [4, 2, 6];
  expect(debuts(durees)).toEqual([0, 4, 6]);
  expect(positionA(durees, 4)).toEqual({ index: 1, temps: 0 });
  expect(positionA(durees, 5.5)).toEqual({ index: 1, temps: 1.5 });
  expect(positionA(durees, -3)).toEqual({ index: 0, temps: 0 });
  // Au bout du film, on voit la dernière image au lieu de repartir au début.
  const fin = positionA(durees, 99);
  expect(fin.index).toBe(2);
  expect(fin.temps).toBeCloseTo(6 - 1 / 30);
});

test('les heures de la règle gardent assez de place pour se lire', () => {
  for (const pixels of [8, 20, 48, 160]) {
    const [a, b] = graduations(200, pixels);
    expect((b - a) * pixels).toBeGreaterThanOrEqual(72);
  }
});

const shots = [4, 2, 6].map((dur, i) => ({ n: i + 1, dur, img: 'ready', vid: 'ready', line: 'Réplique ' + (i + 1), warning: i === 1 }));
async function ouvrir(temps = 0) {
  const target = document.createElement('div');
  document.body.append(target);
  const onaller = vi.fn();
  const app = mount(FriseTemps, { target, props: { shots, cues: [], selected: 1, temps, onaller } });
  await tick();
  return { target, onaller, fermer: () => unmount(app).then(() => target.remove()) };
}

test('au clavier, une seule scène est dans l’ordre de tabulation et les flèches changent de scène', async () => {
  const { target, fermer } = await ouvrir();
  const scenes = target.querySelectorAll('[aria-label="Scènes"] button');
  expect([...scenes].map((b) => b.tabIndex)).toEqual([0, -1, -1]);
  scenes[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await tick();
  expect(document.activeElement).toBe(scenes[1]);
  expect(scenes[1].getAttribute('aria-pressed')).toBe('true');
  // L’alerte ne repose pas sur la couleur de l’icône.
  expect(scenes[1].getAttribute('aria-label')).toContain('à vérifier');
  await fermer();
});

test('une réplique courte se lit en entier quand la suite est vide, et son fond garde la durée de la voix', async () => {
  const target = document.createElement('div');
  const cues = [
    { start: 0, end: 1, text: 'T’es viré, Tino !' },
    { start: 6, end: 7, text: 'Merci.' },
    { start: 7, end: 8, text: 'Au revoir.' },
  ];
  // Largeur nulle sous happy-dom : la scène la plus courte (2 s) impose 54 px par seconde.
  const app = mount(FriseTemps, { target, props: { shots, cues, selected: 1, temps: 0, onaller: vi.fn() } });
  await tick();
  const [seule, serree] = [...target.querySelectorAll('[aria-hidden="true"] > span')].filter((e) =>
    cues.some((c) => c.text === e.textContent.trim()),
  );
  // Coupée à la durée de la voix, elle se réduisait à « T’e… ».
  expect(parseFloat(seule.style.width)).toBe(6 * 54 - 4);
  expect(parseFloat(seule.firstElementChild.style.width)).toBe(54 - 1);
  // Deux répliques qui s’enchaînent ne se recouvrent jamais.
  expect(parseFloat(serree.style.left) + parseFloat(serree.style.width)).toBeLessThan(7 * 54);
  await unmount(app);
});

test('la tête de lecture se déplace aussi au clavier, sans sortir du film', async () => {
  const { target, onaller, fermer } = await ouvrir(11.95);
  const regle = target.querySelector('[role=slider]');
  for (const key of ['ArrowRight', 'PageDown', 'Home']) regle.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  expect(onaller.mock.calls.map(([t]) => +t.toFixed(2))).toEqual([12, 10.95, 0]);
  await fermer();
});

test('glisser suit le pointeur jusqu’au relâchement, puis le survol ne bouge plus rien', async () => {
  const { target, onaller, fermer } = await ouvrir();
  const evenement = (type, clientX) => new PointerEvent(type, { clientX, bubbles: true, button: 0 });
  target.querySelector('[role=slider]').dispatchEvent(evenement('pointerdown', 54));
  window.dispatchEvent(evenement('pointermove', 108));
  window.dispatchEvent(evenement('pointerup', 108));
  window.dispatchEvent(evenement('pointermove', 300));
  // La scène la plus courte dure 2 s et prend 108 px : 54 px par seconde.
  expect(onaller.mock.calls.map(([t]) => t)).toEqual([1, 2]);
  await fermer();
});
