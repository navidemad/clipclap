// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';
import { lireRadar } from '../desktop/src/radar.ts';
import { classement, progression, verifierRadar } from '../src/lib/radar.ts';

const mesure = {
  auteur: 'demo',
  video: '7700000000000000001',
  publication: '2026-01-01T10:00:00.000Z',
  releve: '2026-01-01T13:00:00.000Z',
  vues: 190,
  likes: 5,
  partages: 1,
  depuis: '2026-01-01T11:30:00.000Z',
  avant: 100,
};
const radar = { date: mesure.releve, profiles: { demo: 'FR' }, rows: [mesure] };
const lien = 'https://api.apify.com/v2/key-value-stores/demo/records/radar-12345678901234567890123456789012?signature=exemple';
afterEach(() => vi.unstubAllGlobals());

test('un petit compte qui monte passe devant une vidéo populaire sans deuxième point de comparaison', () => {
  const recente = { ...mesure, vues: 3000, avant: undefined, depuis: undefined };
  expect(progression(mesure).taux).toBe(60);
  expect(progression(recente).taux).toBeNull();
  expect(progression({ ...mesure, avant: 200 }).taux).toBeNull();
  expect(progression({ ...mesure, avant: 190 }).taux).toBe(0);
  expect(classement([recente, mesure], 'vitesse')[0]).toBe(mesure);
  expect(classement([mesure, recente], 'total')[0]).toBe(recente);
});
test('les liens TikTok proviennent de profils et vidéos valides, sans doublons ni mesures impossibles', () => {
  for (const diff of [{ auteur: '../x' }, { video: '?id=x' }, { depuis: mesure.releve }, { vues: -1 }, { likes: '1K' }])
    expect(() => verifierRadar({ ...radar, rows: [{ ...mesure, ...diff }] })).toThrow();
  expect(() => verifierRadar({ ...radar, rows: [mesure, mesure] })).toThrow();
});
test('seul un relevé valide remplace l’accès chiffré, sans redirection ni jeton de compte', async () => {
  const stockage = { lire: () => ({}), ecrire: vi.fn() };
  const coffre = { encryptStringAsync: async () => Buffer.from('chiffré'), decryptStringAsync: async () => ({ result: lien }) };
  const get = vi.fn(async () => Response.json(radar));
  vi.stubGlobal('fetch', get);
  expect(await lireRadar(stockage, coffre)).toBeNull();
  for (const autre of [lien.replace('.com', '.com.example.org'), lien.replace('signature', 'token'), `${lien}&token=x`, {}])
    await expect(lireRadar(stockage, coffre, autre)).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
  get.mockResolvedValueOnce(Response.json({})).mockRejectedValueOnce(Error(lien));
  for (let i = 0; i < 2; i++) await expect(lireRadar(stockage, coffre, lien)).rejects.toThrow(/^Lecture du Radar impossible$/);
  expect(stockage.ecrire).not.toHaveBeenCalled();
  expect(await lireRadar(stockage, coffre, lien)).toEqual(radar);
  expect(stockage.ecrire).toHaveBeenCalledWith({ accesRadar: Buffer.from('chiffré').toString('base64') });
  expect(await lireRadar({ ...stockage, lire: () => ({ accesRadar: 'AAAA' }) }, coffre)).toEqual(radar);
  expect(get).toHaveBeenCalledWith(lien, { redirect: 'error', signal: expect.anything() });
});
