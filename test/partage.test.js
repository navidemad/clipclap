// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Montages } from '../desktop/src/moteur/montages.ts';
import { adresseLocale, Partage } from '../desktop/src/partage.ts';
import { musiqueChoisie } from '../src/lib/musiques.ts';

const FILM = Buffer.from('un film assez long pour être lu par morceaux');
const IMAGE = Buffer.from('miniature');
let dossier, partage, envoi;
beforeEach(() => {
  dossier = realpathSync(mkdtempSync(join(tmpdir(), 'partage-')));
  writeFileSync(join(dossier, 'film.mp4'), FILM);
  writeFileSync(join(dossier, 'mini'), IMAGE);
  envoi = {
    titre: 'Le garage',
    texte: 'Viré !\n\n#garage',
    film: { fichier: join(dossier, 'film.mp4'), taille: FILM.length, type: 'video/mp4' },
    miniature: { fichier: join(dossier, 'mini'), taille: IMAGE.length, type: 'image/png' },
  };
  partage = new Partage(
    async () => envoi,
    () => '127.0.0.1',
  );
});
afterEach(() => {
  partage.fermer();
  vi.useRealTimers();
  rmSync(dossier, { recursive: true, force: true });
});

/** Requête brute : fetch interdit de choisir l'en-tête Host et réécrit les chemins. */
const lire = (adresse, { chemin, methode = 'GET', ...headers } = {}) =>
  new Promise((ok, non) => {
    const { hostname, port, pathname } = new URL(adresse);
    request({ hostname, port, path: chemin ?? pathname, method: methode, headers, agent: false }, (res) => {
      const blocs = [];
      res.on('data', (b) => blocs.push(b));
      res.on('end', () => ok({ statut: res.statusCode, entetes: res.headers, corps: Buffer.concat(blocs) }));
      res.on('error', non);
    })
      .on('error', non)
      .end();
  });

test('le téléphone reçoit le film, la miniature et le texte à partir du seul lien', async () => {
  const { adresse } = await partage.ouvrir('film');
  const page = await lire(adresse);
  expect(page.statut).toBe(200);
  expect(page.corps.toString()).toContain('Viré !\n\n#garage</textarea>');
  // Le rappel suit jusqu’au téléphone : c’est là que l’on publie.
  expect(page.corps.toString()).toContain('active « Contenu généré par l’IA »');
  expect((await lire(`${adresse}film`)).corps).toEqual(FILM);
  expect((await lire(`${adresse}miniature`)).corps).toEqual(IMAGE);
  // Safari ne lit une vidéo que si le serveur répond par morceaux.
  const morceau = await lire(`${adresse}film`, { range: 'bytes=3-6' });
  expect([morceau.statut, morceau.corps.toString()]).toEqual([206, 'film']);
});

test('la réponse dit ce qui part avec le film : le studio prévient ainsi d’une description oubliée avant le scan', async () => {
  expect(await partage.ouvrir('film')).toMatchObject({ miniature: true, texte: true });
  delete envoi.miniature;
  envoi.texte = '';
  const lien = await partage.ouvrir('film');
  expect(lien).toMatchObject({ miniature: false, texte: false });
  expect((await lire(lien.adresse)).corps.toString()).not.toMatch(/La miniature|La description/);
});

test('la musique choisie arrive en texte avec son lien, et un titre piégé reste du texte', async () => {
  envoi.musique = musiqueChoisie(
    { imports: [{ id: '123', titre: '<script>alert(1)</script>', artiste: 'x"' }], films: { film: 'tt:123', autre: 'inconnu' } },
    'film',
  );
  const { adresse, musique } = await partage.ouvrir('film');
  expect(musique).toEqual(envoi.musique);
  const page = (await lire(adresse)).corps.toString();
  expect(page).toContain('<p>&lt;script&gt;alert(1)&lt;/script&gt; — x&quot;</p>');
  expect(page).toContain('href="https://www.tiktok.com/music/-123" target="_blank" rel="noopener noreferrer"');
  expect(page).toMatch(/1\. Le film.*2\. La musique.*3\. La miniature.*4\. La description/s);
  // Un film sans choix, ou un titre inconnu du catalogue, n’envoie rien.
  expect(musiqueChoisie({ films: { film: 'inconnu' } }, 'film')).toBeUndefined();
  expect(musiqueChoisie(undefined, 'film')).toBeUndefined();
});

test('sans le secret, un autre appareil du Wi-Fi n’obtient rien, pas même la confirmation qu’un film existe', async () => {
  const { adresse } = await partage.ouvrir('film');
  const { pathname, host } = new URL(adresse);
  const secret = pathname.split('/')[1];
  const autre = (secret[0] === 'A' ? 'B' : 'A') + secret.slice(1);
  const refus = [
    { chemin: '/' },
    { chemin: '/film' },
    { chemin: `/${autre}/film` },
    { chemin: `/${secret.slice(0, -1)}/film` },
    { chemin: `/${secret}/../film.mp4` },
    { chemin: `/${secret}/film/../../mini` },
    { chemin: `/${secret}/%2e%2e%2ffilm.mp4` },
    { chemin: `/${secret}/film`, methode: 'POST' },
    // Un site malveillant peut faire pointer son propre nom vers cette adresse.
    { chemin: `/${secret}/film`, host: `pirate.example:${host.split(':')[1]}` },
  ];
  for (const demande of refus) {
    const { statut, corps } = await lire(adresse, demande);
    expect([statut, corps.length], JSON.stringify(demande)).toEqual([404, 0]);
  }
});

test('un titre ou une description écrits par une IA restent du texte sur le téléphone', async () => {
  envoi.titre = '<img src=x onerror=alert(1)>';
  envoi.texte = '</textarea><script>alert(1)</script>';
  const { adresse } = await partage.ouvrir('film');
  const { corps, entetes } = await lire(adresse);
  expect(corps.toString()).not.toMatch(/<img src=x|<script>alert/);
  expect(entetes['content-security-policy']).toMatch(/default-src 'none'.*script-src 'nonce-/);
});

test('quitter la publication, demander un autre code ou attendre 30 minutes coupe l’ancien lien', async () => {
  const premier = await partage.ouvrir('film');
  const second = await partage.ouvrir('film');
  await expect(lire(premier.adresse)).rejects.toThrow();
  expect((await lire(second.adresse)).statut).toBe(200);
  partage.fermer();
  await expect(lire(second.adresse)).rejects.toThrow();

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  const { adresse, expire } = await partage.ouvrir('film');
  expect(expire - Date.now()).toBe(30 * 60_000);
  vi.advanceTimersByTime(30 * 60_000);
  vi.useRealTimers();
  await expect(lire(adresse)).rejects.toThrow();
});

test('un écran quitté pendant la préparation ne laisse aucun accès ouvert', async () => {
  let pret;
  const lent = new Partage(
    () => new Promise((ok) => (pret = () => ok(envoi))),
    () => '127.0.0.1',
  );
  const demande = lent.ouvrir('film');
  lent.fermer();
  pret();
  expect(await demande).toEqual({ erreur: 'Envoi fermé.' });
});

test('un échec dit quoi faire : film absent ou ordinateur sans réseau', async () => {
  const absent = new Partage(async () => {
    throw new Error('ENOENT /Users/moi/film.mp4');
  });
  expect((await absent.ouvrir('film')).erreur).toBe('Film introuvable. Relance le montage, puis réessaie.');
  const seul = new Partage(
    async () => envoi,
    () => undefined,
  );
  expect((await seul.ouvrir('film')).erreur).toContain('même Wi-Fi');
});

test('l’adresse choisie est celle que le téléphone peut joindre : le Wi-Fi, jamais un VPN, une machine virtuelle ou Internet', () => {
  const ipv4 = (address, internal = false) => [{ address, internal, family: 'IPv4' }];
  const windows = {
    'vEthernet (WSL)': ipv4('172.20.0.1'),
    'Ethernet 2': ipv4('10.0.0.4'),
    'Wi-Fi': [{ address: 'fe80::1', internal: false, family: 'IPv6' }, ...ipv4('192.168.1.12')],
  };
  expect(adresseLocale(windows)).toBe('192.168.1.12');
  expect(adresseLocale({ ...windows, 'Wi-Fi': [] })).toBe('10.0.0.4');
  expect(adresseLocale({ lo0: ipv4('127.0.0.1', true), utun2: ipv4('10.8.0.2'), en0: ipv4('192.168.1.5') })).toBe('192.168.1.5');
  expect(adresseLocale({ en0: ipv4('169.254.3.4'), en1: ipv4('8.8.8.8'), utun0: ipv4('100.96.1.1') })).toBeUndefined();
});

test('l’envoi prend le dernier MP4 et la miniature valable du film, sans celle qui est à refaire', async () => {
  const id = createHash('sha256').update(IMAGE).digest('hex');
  mkdirSync(join(dossier, 'originaux'));
  writeFileSync(join(dossier, 'originaux', id), IMAGE);
  writeFileSync(
    join(dossier, 'films.json'),
    JSON.stringify({ 'film:a': { jeton: 'j', id: 1, relatif: 'film.mp4', taille: FILM.length, mode: 'incrustes' } }),
  );
  const etat = { publication: { description: 'Viré !', hashtags: ['garage'] } };
  const media = { id, taille: IMAGE.length, type: 'image/png' };
  const moteur = {
    projets: async ({ nom, args }) =>
      nom === 'medias'
        ? args[0].map((cle) => (cle === 'a:mini' ? media : undefined))
        : JSON.stringify(args[0] === 'pkgs' ? { title: 'Tino' } : etat),
  };
  const montages = new Montages(
    dossier,
    moteur,
    { retrouver: (_, relatif) => join(dossier, relatif) },
    () => ({}),
    '',
    () => {},
  );
  expect(await montages.envoi('a')).toEqual({
    titre: 'Tino',
    texte: 'Viré !\n\n#garage',
    film: { fichier: join(dossier, 'film.mp4'), taille: FILM.length, type: 'video/mp4' },
    miniature: { fichier: join(dossier, 'originaux', id), taille: IMAGE.length, type: 'image/png' },
  });
  etat.stale = { mini: true };
  expect((await montages.envoi('a')).miniature).toBeUndefined();
  await expect(montages.envoi('b')).rejects.toThrow('Relance le montage');
});
