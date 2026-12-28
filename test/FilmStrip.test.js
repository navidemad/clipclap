import { mount, tick, unmount } from 'svelte';
import { expect, test } from 'vitest';
import FilmStrip from '../src/components/FilmStrip.svelte';

test('même avec 40 scènes, Tab rejoint la scène choisie puis sort du film, les flèches changent la sélection', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const shots = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, dur: 6, img: 'ready', vid: 'todo' }));
  const app = mount(FilmStrip, { target, props: { shots, selected: 25 } });
  try {
    await tick();
    const frise = target.querySelector('[aria-label="Scènes"]');
    const stops = () => [...frise.querySelectorAll('button,[tabindex]')].filter((el) => el.tabIndex === 0);
    const buttons = frise.querySelectorAll('button');
    expect(stops()).toEqual([buttons[24]]);
    buttons[24].focus();
    buttons[24].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await tick();
    expect(stops()).toEqual([buttons[25]]);
    expect(document.activeElement).toBe(buttons[25]);
    expect(buttons[25].getAttribute('aria-pressed')).toBe('true');
  } finally {
    await unmount(app);
    target.remove();
  }
});

// Remarque d’un créateur : l’alerte posée sous une vignette décalait son texte, et les répliques étaient coupées à trois lignes.
test('l’alerte reste sur l’image et la réplique se lit en entier sous chaque scène', async () => {
  const target = document.createElement('div');
  const line = 'Une réplique bien plus longue que trois lignes. '.repeat(6).trim();
  const scene = { dur: 6, img: 'ready', vid: 'ready', image: '/x', line };
  const shots = [
    { ...scene, n: 1, warning: true },
    { ...scene, n: 2 },
  ];
  const app = mount(FilmStrip, { target, props: { shots, selected: 1 } });
  try {
    await tick();
    const [signalee, saine] = target.querySelectorAll('[aria-label="Scènes"] button');
    expect(signalee.querySelector('img').parentElement.textContent).toContain('À regarder');
    expect(signalee.children).toHaveLength(saine.children.length);
    const texte = signalee.lastElementChild;
    expect(texte.textContent).toBe(line);
    expect(texte.className).not.toMatch(/line-clamp|truncate/);
  } finally {
    await unmount(app);
  }
});

// Un mot ajouté au lancement agrandit le badge et pousse son voisin : la vignette bouge à chaque scène produite.
test('une génération en cours garde le libellé du badge, seules l’icône et la couleur changent', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const shots = [
    { n: 1, dur: 6, img: 'todo', vid: 'todo' },
    { n: 2, dur: 6, img: 'run', vid: 'todo' },
    { n: 3, dur: 6, img: 'err', vid: 'todo' },
    { n: 4, dur: 6, img: 'todo', vid: 'run' },
  ];
  const app = mount(FilmStrip, { target, props: { shots, selected: 1 } });
  try {
    await tick();
    const scenes = [...target.querySelectorAll('[aria-label="Scènes"] button')];
    const [attente, image, echec, video] = scenes.map((scene) => scene.querySelectorAll('.badge'));
    for (const [cours, repos] of [
      [image[0], attente[0]],
      [video[1], attente[1]],
    ]) {
      expect(cours.textContent.trim()).toBe(repos.textContent.trim());
      expect(cours.querySelector('.animate-spin')).toBeTruthy();
      expect(cours.className).toContain('text-info');
    }
    // L’état reste dit en toutes lettres au lecteur d’écran et dans l’infobulle.
    expect(scenes[1].getAttribute('aria-label')).toContain('Image : en cours');
    expect(scenes[3].getAttribute('aria-label')).toContain('vidéo : en cours');
    // Un échec se voit sans mot ajouté, qui passait sur deux lignes : une autre icône et le rouge. Le mot reste lu et dans l’infobulle.
    expect(echec[0].textContent.trim()).toBe(attente[0].textContent.trim());
    expect(echec[0].className).toContain('text-danger');
    expect(echec[0].querySelector('svg').innerHTML).not.toBe(attente[0].querySelector('svg').innerHTML);
    expect(scenes[2].getAttribute('aria-label')).toContain('Image : échec');
  } finally {
    await unmount(app);
    target.remove();
  }
});
