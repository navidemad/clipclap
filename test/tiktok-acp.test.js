// @vitest-environment node
import { expect, test } from 'vitest';
import { demandeTikTok } from '../scripts/acp/protocole.mjs';
import { lireTikTok, videos } from '../scripts/acp/tiktok.mjs';

const lien = 'https://www.tiktok.com/@studio/video/123';
const mp4 = (n) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(12 + n)]);
const pageHtml = (item, id = '__UNIVERSAL_DATA_FOR_REHYDRATION__') =>
  `<html><script id="${id}" type="application/json">${JSON.stringify({
    __DEFAULT_SCOPE__: { 'webapp.video-detail': item ? { statusCode: 0, itemInfo: { itemStruct: item } } : { statusCode: 10204 } },
  })}</script></html>`;
const item = {
  desc: 'Qui a pris ma robe ?',
  author: { uniqueId: 'studio' },
  video: {
    duration: 12,
    playAddr: 'https://v16-webapp.tiktok.com/sd',
    bitrateInfo: [{ Bitrate: 900, PlayAddr: { Width: 1080, Height: 1920, UrlList: ['https://v16-webapp.tiktok.com/hd'] } }],
    downloadAddr: 'https://v16-webapp.tiktok.com/filigrane',
    subtitleInfos: [
      { LanguageCodeName: 'en', Url: 'https://v16-webapp.tiktok.com/en' },
      { LanguageCodeName: 'fr-FR', Url: 'https://v16-webapp.tiktok.com/fr' },
    ],
  },
};

/** Faux TikTok : la page pose un témoin, le serveur vidéo refuse quiconque ne le renvoie pas. */
function tiktok(routes = {}) {
  const appels = [];
  const fetcher = async (url, init = {}) => {
    const headers = new Headers(init.headers);
    appels.push({ url, cookie: headers.get('cookie'), referer: headers.get('referer') });
    if (routes[url]) return routes[url](headers);
    if (url === lien)
      return new Response(pageHtml(item), { headers: { 'content-type': 'text/html', 'set-cookie': 'tt_chain_token=jeton; Path=/' } });
    if (!headers.get('cookie')?.includes('tt_chain_token=jeton')) return new Response('interdit', { status: 403 });
    if (url.endsWith('/fr')) return new Response('WEBVTT\n\n00:00.500 --> 00:01.500\nQui est là ?');
    if (url.endsWith('/en')) return new Response('WEBVTT\n\n00:00.500 --> 00:01.500\nWho?');
    return new Response(mp4(100), { headers: { 'content-type': 'video/mp4' } });
  };
  return { fetcher, appels };
}

test('sans les témoins posés par la page, le serveur vidéo refuse : la liaison les renvoie avec le referer TikTok', async () => {
  const { fetcher, appels } = tiktok();
  const r = await lireTikTok(lien, { fetch: fetcher });
  expect(r.info).toEqual({ desc: 'Qui a pris ma robe ?', author: 'studio', duration: 12 });
  expect(r.video.index).toBe(0);
  expect(r.video.total).toBe(3);
  expect(r.video.data.toString('ascii', 4, 8)).toBe('ftyp');
  const video = appels.find((a) => a.url.endsWith('/hd'));
  expect(video).toMatchObject({ cookie: 'tt_chain_token=jeton', referer: 'https://www.tiktok.com/' });
  // Le français d’abord : la transcription de la source sert de base à l’adaptation française.
  expect(r.subs.map((s) => s.lang)).toEqual(['fr-FR', 'en']);
});

test('la meilleure définition d’abord, la version avec filigrane en dernier, jamais un autre site', () => {
  const v = {
    ...item.video,
    bitrateInfo: [
      ...item.video.bitrateInfo,
      { PlayAddr: { UrlList: ['https://tiktok.com.exemple.org/x', 'http://v16-webapp.tiktok.com/x'] } },
    ],
  };
  expect(videos(v).map((u) => u.split('/').pop())).toEqual(['hd', 'sd', 'filigrane']);
});

test('une page d’erreur ou un fichier qui n’est pas un MP4 n’est pas une vidéo : la liaison passe au miroir suivant', async () => {
  const { fetcher } = tiktok({
    'https://v16-webapp.tiktok.com/hd': () => new Response(Buffer.alloc(30000), { headers: { 'content-type': 'video/mp4' } }),
    'https://v16-webapp.tiktok.com/sd': () => new Response('<html>Accès refusé</html>', { headers: { 'content-type': 'text/html' } }),
  });
  const r = await lireTikTok(lien, { fetch: fetcher });
  expect(r.video.index).toBe(2);
});

test('un nouvel essai reprend à la version demandée sans relire les sous-titres', async () => {
  const { fetcher, appels } = tiktok();
  const r = await lireTikTok(lien, { essai: 2, fetch: fetcher });
  expect(r.video.index).toBe(2);
  expect(r.subs).toEqual([]);
  expect(appels.map((a) => a.url.split('/').pop())).toEqual(['123', 'filigrane']);
});

test('pour une analyse, la liaison lit la description et les sous-titres sans télécharger aucune vidéo', async () => {
  const { fetcher, appels } = tiktok();
  const r = await lireTikTok(lien, { texte: true, fetch: fetcher });
  expect(r.video).toBeUndefined();
  expect(r.info.desc).toBeTruthy();
  expect(appels.some((a) => /hd|sd|filigrane/.test(a.url.split('/').pop()))).toBe(false);
});

test('une redirection hors de TikTok est refusée avant toute lecture', async () => {
  const court = 'https://vm.tiktok.com/abc/';
  const { fetcher, appels } = tiktok({ [court]: () => new Response(null, { status: 302, headers: { location: 'https://exemple.org/' } }) });
  await expect(lireTikTok(court, { fetch: fetcher })).rejects.toThrow(/ne mène pas à une vidéo TikTok/);
  expect(appels).toHaveLength(1);
  await expect(lireTikTok('https://exemple.org/@a/video/1', { fetch: fetcher })).rejects.toThrow(/Colle un lien TikTok/);
});

test('une vidéo privée ou supprimée le dit, au lieu d’une erreur de liaison', async () => {
  const { fetcher } = tiktok({ [lien]: () => new Response(pageHtml(null)) });
  await expect(lireTikTok(lien, { fetch: fetcher })).rejects.toThrow(/privée, supprimée/);
});

test('la demande TikTok ne transporte qu’un lien et un numéro d’essai', () => {
  expect(demandeTikTok({ agent: 'tiktok', url: lien })).toEqual({ url: lien, essai: 0 });
  expect(() => demandeTikTok({ agent: 'tiktok', url: lien, chemin: '/etc' })).toThrow();
  expect(() => demandeTikTok({ agent: 'tiktok', url: lien, essai: -1 })).toThrow();
  expect(() => demandeTikTok({ agent: 'tiktok', url: 3 })).toThrow();
  expect(demandeTikTok({ agent: 'tiktok', url: lien, texte: true })).toEqual({ url: lien, essai: 0, texte: true });
  // Le texte seul ne se combine pas avec une version vidéo, et reste un booléen.
  expect(() => demandeTikTok({ agent: 'tiktok', url: lien, texte: true, essai: 2 })).toThrow();
  expect(() => demandeTikTok({ agent: 'tiktok', url: lien, texte: 'oui' })).toThrow();
});

test('la bibliothèque reçoit le crédit TikTok sans adresse de lecture ni nouvelle requête audio', async () => {
  const music = { id: '7461234567890123456', title: ' Son original ', authorName: 'studio', playUrl: 'https://example.org/secret' };
  const { fetcher, appels } = tiktok({ [lien]: () => new Response(pageHtml({ music })) });
  const { info } = await lireTikTok(lien, { fetch: fetcher });
  expect(info.son).toEqual({ id: music.id, titre: 'Son original', artiste: 'studio' });
  expect(appels.map((a) => a.url)).toEqual([lien]);
});

test('pour transcrire une vidéo avec piste audio séparée, préférer le MP4 complet au flux DASH muet même en plus haute définition', () => {
  const hd = { ...item.video.bitrateInfo[0], Format: 'dash' };
  const mp4 = { Format: 'mp4', PlayAddr: { Width: 540, Height: 960, UrlList: [item.video.playAddr] } };
  const video = { bitrateInfo: [hd, mp4], bitrateAudioInfo: [{}] };
  expect(videos(video)).toEqual([item.video.playAddr, hd.PlayAddr.UrlList[0]]);
  expect(videos({ ...video, bitrateAudioInfo: [] })[0]).toBe(hd.PlayAddr.UrlList[0]);
});

test('un sous-titre lent ne retarde pas le démarrage du MP4 et on garde la piste française', async () => {
  const piste = Promise.withResolvers();
  const { fetcher, appels } = tiktok({ 'https://v16-webapp.tiktok.com/fr': () => piste.promise });
  const lecture = lireTikTok(lien, { fetch: fetcher });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const lance = appels.some((a) => a.url.endsWith('/hd'));
  piste.resolve(new Response('Bonjour'));
  const r = await lecture;
  expect(lance).toBe(true);
  expect(r.subs[0].text).toBe('Bonjour');
  expect(r.video.index).toBe(0);
});
