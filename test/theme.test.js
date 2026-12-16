/* Le texte du studio doit rester lisible (contraste 4,5:1, WCAG AA) sur son thème sombre :
   un réglage de couleur qui casse ça rend un état (« en cours », « échec ») illisible pour certains. */
import { expect, test } from 'vitest';
import { read } from './load.js';

const css = read('src/styles/theme.css');
const tokens = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const lum = (hex) => {
  const c = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const pairs = [
  ...['ink', 'mut', 'acc', 'run', 'ok', 'err'].flatMap((fg) => ['bg', 'panel'].map((bg) => [fg, bg])),
  ['acc-ink', 'acc'],
  ['on-accent', 'accent'],
  ['on-accent', 'acc'],
  ['on-accent', 'magenta'],
  ['accent', 'acc-soft'],
  ['acc', 'acc-soft'],
  ['on-accent', 'fg-subtle'],
  ['disabled-fg', 'disabled-bg'],
  ...['fg', 'fg-muted', 'fg-subtle'].flatMap((fg) => ['app', 'surface', 'input', 'card'].map((bg) => [fg, bg])),
  ['run', 'run-soft'],
  ['ok', 'ok-soft'],
  ['err', 'err-soft'],
  ['danger-fg', 'err-soft'],
  ['ink', 'acc-soft'],
  // Étiquettes posées sur une image ou une vidéo, textes des creux
  ['ink', 'sunk'],
  ['mut', 'sunk'],
];

test.each(pairs)('%s sur %s se lit sur le thème sombre', (fg, bg) => {
  expect(ratio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
});

test("un seul thème, sombre : l'interface ne bascule pas en clair selon le réglage du système", () => {
  expect(css).not.toMatch(/light-dark\(/);
  expect(css).toMatch(/color-scheme:\s*dark;/);
  expect(css).not.toMatch(/color-scheme:\s*light/);
  expect(read('src/components/SettingsView.svelte')).not.toMatch(/Thème|theme/);
});
