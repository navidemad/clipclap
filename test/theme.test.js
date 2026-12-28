/* Le texte du studio doit rester lisible (contraste 4,5:1, WCAG AA) sur son thème sombre :
   un réglage de couleur qui casse ça rend un état (« en cours », « échec ») illisible pour certains. */

import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { read } from './load.js';

/** Fichiers qui portent des classes : composants, primitives, états et points d'entrée */
const sources = () =>
  [
    'src/components',
    'src/components/kit',
    'src/components/ui',
    'src/lib',
    'src/entrypoints',
    'src/entrypoints/studio',
    'src/entrypoints/kit',
  ].flatMap((d) =>
    readdirSync(d)
      .filter((f) => /\.(svelte|ts)$/.test(f))
      .map((f) => `${d}/${f}`),
  );

const css = read('src/styles/theme.css');
const tokens = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const lum = (hex) => {
  const c = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
test('une piste en creux reste plus sombre que le fond de la page', () => {
  expect(lum(tokens.sunk)).toBeLessThan(lum(tokens.app));
});

const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const pairs = [
  ...['fg', 'fg-muted', 'fg-subtle'].flatMap((fg) => ['app', 'sunk', 'input', 'surface', 'card', 'raised'].map((bg) => [fg, bg])),
  ...['link', 'success', 'info', 'warning', 'danger'].flatMap((fg) => ['app', 'card', 'raised'].map((bg) => [fg, bg])),
  // Les trois lignes du bandeau : des textes et des états sur chacune
  ...['fg', 'fg-muted', 'fg-subtle', 'success', 'warning'].map((fg) => [fg, 'partie']),
  ['danger', 'sunk'],
  ['fg', 'success-strong'],
  ['on-accent', 'accent'],
  ['on-accent', 'link'],
  ['on-accent', 'spark'],
  ['on-accent', 'fg-subtle'],
  ['accent', 'accent-soft'],
  ['link', 'accent-soft'],
  ['fg', 'accent-soft'],
  ['disabled-fg', 'disabled-bg'],
  ['disabled-fg', 'card'],
  ['disabled-fg', 'raised'],
  ['success', 'success-soft'],
  ['warning', 'warning-soft'],
  ['info', 'info-soft'],
  ['danger', 'danger-soft'],
  ['danger-fg', 'danger-soft'],
  // Corps d'un encart (Notice) : le titre porte le ton, le message reste en `fg`
  ...['info-soft', 'warning-soft', 'danger-soft'].map((bg) => ['fg', bg]),
  // Initiales des services d'IA (MarqueIA) : la couleur vient de la marque, le texte s'y adapte
  ...['claude', 'gpt', 'grok'].map((s) => ['on-accent', `marque-${s}`]),
  ['fg', 'marque-wan'],
  // Message éphémère, seul élément clair
  ['app', 'fg'],
];

test.each(pairs)('%s sur %s se lit sur le thème sombre', (fg, bg) => {
  expect(ratio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
});

test("un seul thème, sombre : l'interface ne bascule pas en clair selon le réglage du système", () => {
  expect(css).not.toMatch(/light-dark\(/);
  expect(css).toMatch(/color-scheme:\s*dark;/);
  expect(css).not.toMatch(/color-scheme:\s*light/);
  for (const vue of ['Accounts', 'Writing', 'Media', 'Files'])
    expect(read(`src/components/Settings${vue}.svelte`)).not.toMatch(/Thème|theme/);
});

// Deux noms pour le même rôle (« ink » et « fg », « err » et « danger ») ont déjà coexisté : chaque écran
// choisissait le sien, et régler une couleur ne changeait que la moitié de l'interface.
const names = [...css.matchAll(/--color-([\w-]+):/g)].map((m) => m[1]);
test('un rôle, un jeton : aucun ancien nom ne revient dans le thème', () => {
  const retired = 'bg panel line ink mut acc acc-ink acc-soft run run-soft ok ok-soft err err-soft'.split(' ');
  expect(names.filter((n) => retired.includes(n))).toEqual([]);
  expect(new Set(names).size).toBe(names.length);
});
test('chaque jeton de couleur a son rôle dans DESIGN.md et sa pastille sur la page Kit UI', () => {
  // Un jeton sans rôle écrit sert vite à tout : c'est par là que les doublons sont arrivés
  const table = read('DESIGN.md')
    .split(/^## /m)
    .find((s) => s.startsWith('2. Couleurs'));
  const kit = read('src/components/kit/Theme.svelte');
  expect(names.filter((n) => !table.includes(`| \`${n}\` |`))).toEqual([]);
  expect(names.filter((n) => !kit.includes(`['${n}',`))).toEqual([]);
});
test('une classe de couleur ne nomme que des jetons du thème', () => {
  // Tailwind ignore en silence une classe inconnue : « text-fg-muted » après un renommage donnerait un texte sans couleur
  const known = new Set([...names, 'transparent', 'current', 'inherit', 'white', 'black', 'drama']);
  const util =
    /(?<![\w-])(?:[\w-]+:)*(?:bg|text|border(?:-[lrtbxyse])?|ring(?:-offset)?|outline|fill|stroke|divide|decoration|caret|placeholder)-([a-z][a-z-]*?)(?:\/\d+)?(?![\w-])/g;
  const other =
    /^(?:xs|sm|base|lg|xl|left|right|center|start|end|justify|wrap|nowrap|balance|pretty|ellipsis|clip|none|solid|dashed|dotted|double|hidden|collapse|separate|inset|offset|cover|contain|fixed|local|scroll|auto|repeat|bottom|top|clip-text|no-repeat|x|y|t|b|l|r|s|e|x-reverse|y-reverse|linear|radial|conic|gradient-to-[a-z]+|linear-to-[a-z]+|underline|from-font|opacity|blend-[a-z-]+|origin-[a-z-]+|position|size|current|dasharray|dashoffset|width|radius|shadow|linecap|linejoin)$/;
  const found = [];
  for (const f of sources())
    for (const m of read(f).matchAll(util))
      if (!known.has(m[1]) && !known.has(m[0]) && !other.test(m[1]) && !/^(?:\d|\[)/.test(m[1])) found.push(`${f}  ${m[0]}`);
  expect([...new Set(found)]).toEqual([]);
});

test('un bouton indisponible ne doit pas sembler survolé à côté d’une action possible', () => {
  expect(lum(tokens['disabled-bg'])).toBeLessThanOrEqual(lum(tokens.card));
  // Deux actions discrètes, une seule disponible. L’écart entre leurs textes doit rester perceptible.
  expect(ratio(tokens['fg-muted'], tokens['disabled-fg'])).toBeGreaterThanOrEqual(1.7);
});

test('le bord des champs se distingue du fond intérieur et des surfaces qui l’entourent', () => {
  expect(read('src/components/ui.ts')).toContain('border-border-field');
  for (const bg of ['input', 'card', 'raised', 'card-hover']) {
    expect(ratio(tokens['border-field'], tokens[bg]), bg).toBeGreaterThanOrEqual(3);
  }
});
