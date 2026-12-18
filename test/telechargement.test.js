import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import { afficher, copier } from '../site/telechargement.js';

const depot = 'https://github.com/navidemad/clipclap/releases';
function publication(version, prefixe = 'ClipClap') {
  const tag = `coquille-v${version}`;
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: ['mac-arm64.zip', 'mac-x64.dmg', 'windows-x64.exe', 'mac-arm64.dmg'].map((suffixe) => {
      const name = `${prefixe}-${version}-${suffixe}`;
      return { name, size: 139097423, state: 'uploaded', browser_download_url: `${depot}/download/${tag}/${name}` };
    }),
  };
}

const liens = () => [...document.querySelectorAll('ul a')].map((a) => a.href);
beforeEach(() => {
  const html = readFileSync('site/index.html', 'utf8');
  document.body.replaceChildren(new DOMParser().parseFromString(html.slice(html.indexOf('<main>')), 'text/html').querySelector('main'));
});

test('chaque version propose seulement les deux installateurs utiles, même si elle contient aussi des ZIP et un DMG Intel', () => {
  for (const version of ['0.9.3', '1.12.10']) {
    afficher(publication(version));
    expect(liens()).toEqual(
      ['mac-arm64.dmg', 'windows-x64.exe'].map((nom) => `${depot}/download/coquille-v${version}/ClipClap-${version}-${nom}`),
    );
    expect(document.querySelector('main').textContent).toContain(version);
    expect(document.querySelector('ul li').textContent).toContain('139 Mo');
  }
});

test('une version publiée avant ClipClap reste téléchargeable sous son ancien nom', () => {
  afficher(publication('0.9.9', 'Studio-local'));
  expect(liens()).toEqual(['mac-arm64.dmg', 'windows-x64.exe'].map((nom) => `${depot}/download/coquille-v0.9.9/Studio-local-0.9.9-${nom}`));
});

test('le guide reste lisible sans GitHub et suit le téléchargement choisi même sur un autre système', () => {
  const guide = document.querySelector('#installation');
  expect(guide.querySelectorAll('ol')).toHaveLength(2);
  afficher(publication('0.9.3'));
  for (const [index, cible] of [
    [1, 'windows'],
    [0, 'mac'],
  ]) {
    const lien = document.querySelectorAll('ul a')[index];
    lien.addEventListener('click', (e) => e.preventDefault());
    lien.click();
    expect(guide.querySelector('input:checked').value).toBe(cible);
  }
  afficher(undefined);
  expect(guide.querySelector('details').closest('[hidden]')).toBeNull();
});

test('la page ne dirige jamais les visiteurs vers un autre dépôt ou un transfert en cours', () => {
  const edition = publication('1.0.0');
  edition.assets[2].browser_download_url = 'https://exemple.invalid/faux.exe';
  edition.assets[3].state = 'starter';
  afficher(edition);
  expect(liens()).toHaveLength(0);
  edition.assets[3].state = 'uploaded';
  afficher(edition);
  expect(liens()).toEqual([edition.assets[3].browser_download_url]);
});

test('le lien GitHub reste visible si aucune version publiquement installable n’est disponible', () => {
  for (const entree of [
    undefined,
    { ...publication('1.0.0'), assets: [] },
    { ...publication('1.0.0'), assets: [publication('1.0.0').assets[1]] },
    { ...publication('1.0.0'), prerelease: true },
    { tag_name: 'canal-coquille' },
  ]) {
    afficher(publication('0.9.3'));
    afficher(entree);
    expect(liens()).toHaveLength(0);
    expect(document.querySelector('a[href$="/releases/latest"]').closest('[hidden]')).toBeNull();
  }
});

// Trois endroits montrent la même commande : la page, SETUP.md et l'en-tête de chaque script.
// Une commande qui diverge installerait depuis une adresse morte sans que personne ne le voie.
test('la page, le guide et les scripts donnent exactement les mêmes commandes d’installation', () => {
  const setup = readFileSync('SETUP.md', 'utf8');
  for (const [systeme, script] of [
    ['mac', 'scripts/installer/mac.sh'],
    ['windows', 'scripts/installer/windows.ps1'],
  ]) {
    const commande = document.querySelector(`#commande-${systeme}`).textContent;
    expect(commande).toContain(`/main/${script} | `);
    expect(setup).toContain(`\n${commande}\n`);
    expect(readFileSync(script, 'utf8')).toContain(`#   ${commande}\n`);
  }
});

test('le bouton copie la commande telle quelle, et n’apparaît pas sans presse-papiers', async () => {
  const boutons = () => [...document.querySelectorAll('[data-copier]')];
  copier(null);
  expect(boutons().every((b) => b.hidden)).toBe(true);
  const copies = [];
  copier({ writeText: async (t) => copies.push(t) });
  expect(boutons().every((b) => !b.hidden)).toBe(true);
  boutons()[1].click();
  await vi.waitFor(() => expect(copies).toHaveLength(1));
  expect(copies[0]).toBe(document.querySelector('#commande-windows').textContent);
  expect(document.querySelector('#copie').textContent).toBe('Commande copiée. Colle-la dans le terminal.');
});
