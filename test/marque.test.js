/* La marque « Studio TikTok » (DESIGN.md, section 12) : un logo aux couleurs du thème, et un nom affiché
   qui ne touche pas aux identifiants dont dépendent la mise à jour et les projets déjà enregistrés. */
import { expect, test } from 'vitest';
import { read } from './load.js';

const css = read('src/styles/theme.css');
const token = (name) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, 'i'))[1].toLowerCase();
const logo = read('src/public/logo.svg').toLowerCase();
const stops = [...logo.matchAll(/<stop[^>]*stop-color="(#[0-9a-f]{6})"/g)].map((m) => m[1]);

test('le logo commence et finit comme le bouton principal : régler une couleur sans l’autre ferait deux marques', () => {
  expect(stops.at(0)).toBe(token('accent'));
  expect(stops.at(-1)).toBe(token('spark'));
  // Les traits (yeux, bouche, clap) sont dans la nuit du fond, pour que le personnage reste lisible à 16 px
  expect(logo).toContain(`fill="${token('app')}"`);
});

test('l’icône de l’app reprend le dessin du logo, pas une copie qui divergerait', () => {
  const icone = read('desktop/ressources/icon.svg').toLowerCase();
  const dessin = logo.slice(logo.indexOf('<rect'), logo.lastIndexOf('</svg>')).trim();
  expect(icone).toContain(dessin);
  for (const stop of stops) expect(icone).toContain(stop);
});

test('le studio s’affiche sous le nom de sa marque', () => {
  expect(read('studio.html')).toContain('<title>Studio TikTok</title>');
  expect(read('src/components/Brand.svelte')).toContain('>Studio TikTok</span>');
  expect(read('desktop/src/main.ts')).toContain("title: 'Studio TikTok'");
});

test('le nom technique ne change pas avec la marque : la mise à jour et les projets en dépendent', () => {
  const paquet = JSON.parse(read('desktop/package.json'));
  // preparerMac refuse une archive dont le .app ne porte pas le nom de l’app installée :
  // renommer le paquet bloquerait toutes les mises à jour déjà en circulation.
  expect(paquet.productName).toBe('Studio local');
  expect(paquet.build.productName).toBe('Studio local');
  expect(paquet.build.appId).toBe('fr.studio.local');
  // Les projets et les réglages sont rangés dans ce dossier : le renommer les ferait disparaître.
  expect(read('desktop/src/main.ts')).toContain("join(base, 'Studio local app')");
  // Les sauvegardes déjà faites portent cette extension.
  expect(read('src/components/StudioTransfer.svelte')).toContain('accept=".studio-local"');
});
