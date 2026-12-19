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

test('chaque version propose seulement l’EXE Windows, même si elle contient aussi des ZIP et un DMG Intel', () => {
  for (const version of ['0.9.3', '1.12.10']) {
    afficher(publication(version));
    expect(liens()).toEqual([`${depot}/download/coquille-v${version}/ClipClap-${version}-windows-x64.exe`]);
    expect(document.querySelector('main').textContent).toContain(version);
    expect(document.querySelector('ul li').textContent).toContain('139 Mo');
  }
});

test('une version publiée avant ClipClap reste téléchargeable sous son ancien nom', () => {
  afficher(publication('0.9.9', 'Studio-local'));
  expect(liens()).toEqual([`${depot}/download/coquille-v0.9.9/Studio-local-0.9.9-windows-x64.exe`]);
});

test('le guide Windows reste lisible hors ligne et ne propose plus d’installation Mac', () => {
  afficher(undefined);
  const guide = document.querySelector('#installation');
  expect(guide.querySelectorAll('ol')).toHaveLength(1);
  expect(guide.textContent).toContain('PowerShell');
  expect(guide.textContent).not.toMatch(/Mac|dmg|mac.sh/);
  expect(guide.querySelector('details').closest('[hidden]')).toBeNull();
});

test('la page ne dirige jamais les visiteurs vers un autre dépôt ou un transfert en cours', () => {
  const edition = publication('1.0.0');
  edition.assets[2].browser_download_url = 'https://exemple.invalid/faux.exe';
  const url = publication('1.0.0').assets[2].browser_download_url;
  afficher(edition);
  expect(liens()).toHaveLength(0);
  edition.assets[2].browser_download_url = url;
  edition.assets[2].state = 'starter';
  afficher(edition);
  expect(liens()).toHaveLength(0);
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

test('la page et le guide donnent la commande du script PowerShell publié', () => {
  const script = 'scripts/installer/windows.ps1';
  const commande = document.querySelector('#commande-windows').textContent;
  expect(commande).toContain(`/main/${script} | `);
  expect(readFileSync('SETUP.md', 'utf8')).toContain(`\n${commande}\n`);
  expect(readFileSync(script, 'utf8')).toContain(`#   ${commande}\n`);
});

test('le bouton copie la commande telle quelle, et n’apparaît pas sans presse-papiers', async () => {
  const boutons = () => [...document.querySelectorAll('[data-copier]')];
  copier(null);
  expect(boutons().every((b) => b.hidden)).toBe(true);
  const copies = [];
  copier({ writeText: async (t) => copies.push(t) });
  expect(boutons().every((b) => !b.hidden)).toBe(true);
  boutons()[0].click();
  await vi.waitFor(() => expect(copies).toHaveLength(1));
  expect(copies[0]).toBe(document.querySelector('#commande-windows').textContent);
  expect(document.querySelector('#copie').textContent).toBe('Commande copiée. Colle-la dans le terminal.');
});
