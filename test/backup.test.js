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
  const style = { ...defaultMix, yellow: true, font: 14, couper: false };
  const files = new Map([
    ['music', new Blob(['piste'])],
    ['video:1', new Blob(['clip'])],
  ]);
  files.mix = { ...style, music: 'mp3', volume: 15, duck: true, fade: true };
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
