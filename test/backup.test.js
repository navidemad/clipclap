import { expect, test } from 'vitest';
import { packFilm, unpackFilm } from '../src/lib/backup';

test('une vidéo tronquée ne doit pas créer un film partiellement restauré', async () => {
  const film = packFilm({ html: 'La mariée', files: new Map([['video:1', new Blob(['clip'])]]) });
  await expect(unpackFilm(film.slice(0, film.size - 1))).rejects.toThrow('Sauvegarde');
});
test('les conversations et droits de dossier restent sur la machine source', async () => {
  const film = packFilm({ html: 'Les invités', files: new Map(), botUrl: 'confidentiel', folder: 'Privé' });
  expect(await film.text()).not.toMatch(/confidentiel|Privé/);
  expect((await unpackFilm(film)).html).toBe('Les invités');
});
test('une sauvegarde conserve les pauses corrigées du clip sans réinjecter de métadonnée étrangère', async () => {
  const files = new Map([['video:1', new Blob(['clip'])]]);
  files.timings = { 'video:1': [{ start: 1, end: 3, extra: 'inconnu' }] };
  expect((await unpackFilm(packFilm({ html: 'essai', files }))).files.timings).toEqual({ 'video:1': [{ start: 1, end: 3 }] });
});
test('un film publié le reste après restauration, et une date invalide est refusée', async () => {
  const files = new Map();
  files.publie = 1798000000000;
  expect((await unpackFilm(packFilm({ html: 'essai', files }))).files.publie).toBe(1798000000000);
  files.publie = 'hier';
  await expect(unpackFilm(packFilm({ html: 'essai', files }))).rejects.toThrow('Sauvegarde');
});
test('une ancienne prise emporte ses propres sous-titres sans écraser la vidéo retenue', async () => {
  const key = `take:${crypto.randomUUID()}:video:1`;
  const files = new Map([
    ['video:1', new Blob(['B'])],
    [key, new Blob(['A'])],
  ]);
  files.timings = { [key]: [{ start: 1, end: 3 }] };
  const restored = (await unpackFilm(packFilm({ html: 'essai', files }))).files;
  expect(restored.timings).toEqual(files.timings);
  expect(await restored.get(key).text()).toBe('A');
  expect(await restored.get('video:1').text()).toBe('B');
});
test('une ancienne sauvegarde .studio s’ouvre sans sa musique et garde le style, que la piste soit présente ou non', async () => {
  // La musique s’ajoute dans TikTok. Refuser le fichier ferait perdre le film entier pour une piste devenue inutile.
  const { defaultMix } = await import('../src/lib/mix');
  const style = { ...defaultMix, font: 14, couper: false };
  const files = new Map([
    ['music', new Blob(['piste'])],
    ['video:1', new Blob(['clip'])],
  ]);
  files.mix = { ...style, yellow: true, music: 'mp3', volume: 15, duck: true, fade: true };
  for (const piste of [true, false]) {
    if (!piste) files.delete('music');
    const copy = await unpackFilm(packFilm({ html: 'essai', files }));
    expect(copy.files.mix).toEqual(style);
    expect([...copy.files.keys()]).toEqual(['video:1']);
    expect(await copy.files.get('video:1').text()).toBe('clip');
  }
});
test('le bilan restauré ne peut pas introduire un coût négatif ni un identifiant de requête', async () => {
  const files = new Map();
  files.bilan = { image: 0.2, demandes: [{ sortie: 'mini', ms: 800, reprise: false, request: 'secret' }] };
  const copie = () => unpackFilm(packFilm({ html: 'film', files }));
  expect((await copie()).files.bilan).toEqual({ image: 0.2, demandes: [{ sortie: 'mini', ms: 800, reprise: false }] });
  files.bilan.image = -1;
  await expect(copie()).rejects.toThrow('Bilan');
});
test('le fichier .studio garde les prompts Higgsfield, l’origine des vidéos et l’heure des images', async () => {
  const prise = `take:${crypto.randomUUID()}:video:1`;
  const contenu = () => {
    const files = new Map([
      ['scene:1', new Blob(['image'])],
      ['video:1', new Blob(['B'])],
      [prise, new Blob(['A'])],
    ]);
    files.magi = { 1: { texte: 'Mon plan', source: '[]', modifie: true, request: 'secret' } };
    files.publication = { description: 'Viré !', hashtags: ['tino'], modifie: true, request: 'secret' };
    files.moteurs = { 'video:1': 'grok', [prise]: 'wan' };
    files.dates = { 'scene:1': 1700000000000 };
    return files;
  };
  const copie = (files) => unpackFilm(packFilm({ html: 'film', files }));
  const { files } = await copie(contenu());
  expect(files.magi).toEqual({ 1: { texte: 'Mon plan', source: '[]', modifie: true } });
  expect(files.publication).toEqual({ description: 'Viré !', hashtags: ['tino'], modifie: true });
  expect(files.moteurs).toEqual({ 'video:1': 'grok', [prise]: 'wan' });
  expect(files.dates).toEqual({ 'scene:1': 1700000000000 });
  // Une valeur inconnue ferait afficher un service qui n'existe pas ou croire un prompt à jour.
  for (const [champ, valeur] of [
    ['magi', { 1: { texte: 3, source: '[]' } }],
    ['publication', { description: 'Viré !', hashtags: ['#deux mots'] }],
    ['moteurs', { 'video:1': 'autre' }],
    ['moteurs', { 'scene:1': 'wan' }],
    ['dates', { 'scene:1': 'hier' }],
    ['musiqueRadar', { titre: 'After Dark' }],
  ])
    await expect(copie(Object.assign(contenu(), { [champ]: valeur }))).rejects.toThrow('Sauvegarde');
  // Une sauvegarde d'avant n'a aucun de ces champs.
  const ancienne = (await copie(new Map([['video:1', new Blob(['clip'])]]))).files;
  expect([ancienne.magi, ancienne.moteurs, ancienne.dates]).toEqual([undefined, undefined, undefined]);
});
