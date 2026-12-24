/* La marque ClipClap (DESIGN.md, section 12) : un logo aux couleurs du thème, un seul nom partout,
   et les projets d'avant le changement de nom retrouvés au premier lancement. */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { dossierDonnees, dossierLancement } from '../desktop/src/donnees.ts';
import { isBackup } from '../src/lib/studioArchive';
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

test('l’icône de l’app et celle du site reprennent le dessin du logo, pas une copie qui divergerait', () => {
  const dessin = logo.slice(logo.indexOf('<rect'), logo.lastIndexOf('</svg>')).trim();
  for (const icone of ['desktop/ressources/icon.svg', 'site/icone.svg']) expect(read(icone).toLowerCase()).toContain(dessin);
});

test('un seul nom, du paquet à la page : le Dock, la fenêtre et la barre latérale disent la même chose', () => {
  const paquet = JSON.parse(read('desktop/package.json'));
  expect(paquet.productName).toBe('ClipClap');
  expect(paquet.build.productName).toBe('ClipClap');
  expect(paquet.build.mac.artifactName).toMatch(/^ClipClap-/);
  expect(paquet.build.win.artifactName).toMatch(/^ClipClap-/);
  // Les notifications Windows exigent le même identifiant que le raccourci créé par l'installateur
  expect(read('desktop/src/main.ts')).toContain(`setAppUserModelId('${paquet.build.appId}')`);
  expect(read('desktop/src/main.ts')).toContain("title: 'ClipClap'");
  expect(read('studio.html')).toContain('<title>ClipClap</title>');
  expect(read('src/components/Brand.svelte')).toContain('>ClipClap</span>');
  expect(read('site/index.html')).toContain('<title>Télécharger ClipClap pour Windows</title>');
});

test('l’interface dit toujours ClipClap : « le Studio » laissait croire à une seconde application', () => {
  const fichiers = ['src', 'desktop/src'].flatMap((dossier) =>
    readdirSync(dossier, { recursive: true })
      .filter((f) => /\.(svelte|ts)$/.test(f))
      .map((f) => join(dossier, f)),
  );
  // Les commentaires s’adressent aux mainteneurs. `delivery.ts` reconnaît encore les anciens messages des journaux.
  const visible = (f) =>
    read(f)
      .replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|\s)\/\/ .*$/gm, '');
  const fautes = fichiers.filter((f) => !f.endsWith('delivery.ts') && /\b(?:le|du|au|ce|un|ton) studio\b/i.test(visible(f)));
  expect(fautes).toEqual([]);
});

test('au premier lancement, ClipClap reprend les projets rangés sous l’ancien nom « Studio local app »', ({ onTestFinished }) => {
  const base = mkdtempSync(join(tmpdir(), 'clipclap-'));
  onTestFinished(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, 'Studio local app'));
  writeFileSync(join(base, 'Studio local app', 'studio.sqlite'), 'projets');
  // Electron peut avoir créé un dossier vide au nouveau nom : il ne doit pas masquer les projets
  mkdirSync(join(base, 'ClipClap'));
  expect(dossierDonnees(base)).toBe(join(base, 'ClipClap'));
  expect(readdirSync(join(base, 'ClipClap'))).toEqual(['studio.sqlite']);
  expect(readdirSync(base)).toEqual(['ClipClap']);
  // Les lancements suivants gardent le nouveau dossier, même si un ancien réapparaît
  mkdirSync(join(base, 'Studio local app'));
  expect(dossierDonnees(base)).toBe(join(base, 'ClipClap'));
});

test('si l’ancien dossier ne peut pas être renommé, l’app l’utilise encore plutôt que de démarrer vide', ({ onTestFinished }) => {
  const base = mkdtempSync(join(tmpdir(), 'clipclap-'));
  onTestFinished(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, 'Studio local app'));
  const verrou = () => {
    throw new Error('EBUSY');
  };
  expect(dossierDonnees(base, verrou)).toBe(join(base, 'Studio local app'));
  expect(dossierDonnees(join(base, 'vide'))).toBe(join(base, 'vide', 'ClipClap'));
});

// Le verrou d’instance d’Electron suit le dossier de données : avec le même dossier, ouvrir l’app installée
// pendant `bun run app` ramènerait la fenêtre de développement, et le code en cours modifierait les vrais projets.
test('l’app de développement a son propre profil et ne touche ni aux projets installés ni à l’ancien dossier', ({ onTestFinished }) => {
  const base = mkdtempSync(join(tmpdir(), 'clipclap-'));
  onTestFinished(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, 'Studio local app'));
  expect(dossierLancement(base, false)).toBe(join(base, 'ClipClap (développement)'));
  expect(readdirSync(base)).toEqual(['Studio local app']);
  expect(dossierLancement(base, true)).toBe(join(base, 'ClipClap'));
});

test('une sauvegarde faite avant ClipClap s’ouvre toujours', () => {
  expect(isBackup('clipclap-1.clipclap')).toBe(true);
  expect(isBackup('studio-1.studio-local')).toBe(true);
  expect(isBackup('film.studio')).toBe(false);
});
