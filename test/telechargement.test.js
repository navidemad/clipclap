import { readFileSync } from 'node:fs';
import { beforeEach, expect, test } from 'vitest';
import { afficher } from '../site/telechargement.js';

const depot = 'https://github.com/navidemad/studio-tiktok/releases';
function publication(version) {
  const tag = `coquille-v${version}`;
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: ['mac-arm64.zip', 'mac-x64.dmg', 'windows-x64.exe', 'mac-arm64.dmg'].map((suffixe) => {
      const name = `Studio-local-${version}-${suffixe}`;
      return { name, size: 139097423, state: 'uploaded', browser_download_url: `${depot}/download/${tag}/${name}` };
    }),
  };
}

const liens = () => [...document.querySelectorAll('li a')].map((a) => a.href);
beforeEach(() => {
  const html = readFileSync('site/index.html', 'utf8');
  document.body.replaceChildren(new DOMParser().parseFromString(html.slice(html.indexOf('<main>')), 'text/html').querySelector('main'));
});

test('une nouvelle publication remplace les trois liens, même si les ZIP précèdent les installateurs', () => {
  for (const version of ['0.9.3', '1.12.10']) {
    afficher(publication(version));
    expect(liens()).toEqual(
      ['mac-arm64.dmg', 'mac-x64.dmg', 'windows-x64.exe'].map(
        (nom) => `${depot}/download/coquille-v${version}/Studio-local-${version}-${nom}`,
      ),
    );
    expect(document.querySelector('main').textContent).toContain(version);
    expect(document.querySelector('li').textContent).toContain('139 Mo');
  }
});

test('la fin du support Intel ne bloque ni Apple Silicon ni Windows et ne laisse aucun ancien lien', () => {
  afficher(publication('0.9.3'));
  const edition = publication('0.10.0');
  edition.assets = edition.assets.filter((f) => !f.name.endsWith('mac-x64.dmg'));
  afficher(edition);
  expect(liens()).toEqual([edition.assets[2].browser_download_url, edition.assets[1].browser_download_url]);
  expect(document.querySelector('details').textContent).toContain('aucun fichier pour les Mac Intel');
});

test('la page ne dirige jamais les visiteurs vers un autre dépôt ou un transfert en cours', () => {
  const edition = publication('1.0.0');
  edition.assets[2].browser_download_url = 'https://exemple.invalid/faux.exe';
  edition.assets[1].state = 'starter';
  afficher(edition);
  expect(liens()).toEqual([edition.assets[3].browser_download_url]);
});

test('le lien GitHub reste visible si aucune version publiquement installable n’est disponible', () => {
  for (const entree of [
    undefined,
    { ...publication('1.0.0'), assets: [] },
    { ...publication('1.0.0'), prerelease: true },
    { tag_name: 'canal-coquille' },
  ]) {
    afficher(publication('0.9.3'));
    afficher(entree);
    expect(liens()).toHaveLength(0);
    expect(document.querySelector('a[href$="/releases/latest"]').closest('[hidden]')).toBeNull();
  }
});
