import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));

import { acp } from '../src/lib/acp';
import { dialogueCheck } from '../src/lib/dialogueCheck';
import { ecartsRythme, lireRythme, paroleScene, phraseRythme, proposerRythme } from '../src/lib/rythme';
import { read } from './load';

const mots = (n) => `${'mot '.repeat(n - 1)}fin.`;
const scene = (n, dur, ...repliques) => ({
  n,
  dur,
  vid: `Plan serré.\n${repliques.map((r, i) => `RÉPLIQUE ${i + 1} — LINA : "${r}"`).join('\n')}\nSON : pluie`,
});
const juste = scene(1, 6, mots(12), mots(10));
const rapide = scene(2, 6, `(essoufflée) ${mots(18)}`, mots(18));
const lente = scene(3, 10, mots(4), mots(4));
const film = [juste, rapide, lente];
const ecarts = ecartsRythme(film);
const repondre = (scenes) => JSON.stringify({ scenes });

beforeEach(() => {
  acp.mockReset();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(read('src/public/prompt-rythme.txt')));
});

test('seules les scènes qui changeraient la vidéo sont signalées, en une phrase, avec le nombre de mots qui les corrige', () => {
  expect(ecarts.map((e) => [e.scene.n, e.allure])).toEqual([
    [2, 'vite'],
    [3, 'lent'],
  ]);
  expect(phraseRythme(ecarts)).toBe('La scène 2 parle trop vite. La scène 3 parle trop lentement.');
  expect(phraseRythme([ecarts[0], { ...ecarts[0], scene: { ...rapide, n: 5 } }])).toBe('Les scènes 2 et 5 parlent trop vite.');
  // Le nombre de mots annoncé à l’IA doit vraiment régler l’écart, sinon sa proposition serait refusée.
  for (const { scene: s, mots: cible } of ecarts) {
    const moitie = Math.floor(cible.max / 2);
    expect(dialogueCheck(scene(s.n, s.dur, mots(moitie), mots(cible.max - moitie))).allure).toBeUndefined();
  }
});

// « 2 mots par seconde » ne parlait à personne, et le calcul oubliait le temps du geste.
test('l’éditeur donne le temps qui reste pour parler, et la même alerte qu’avant de payer', () => {
  const posee = { n: 2, dur: 6, vid: `RYTHME : vif | geste 1 s | silence 0,5 s\nRÉPLIQUE 1 — LINA : "${mots(12)}"` };
  expect(paroleScene(posee)).toEqual({ resume: '12 mots à dire en 4,5 s environ', alerte: '' });
  expect(paroleScene(scene(1, 6, 'Non.')).resume).toBe('1 mot à dire en 6 s environ');
  expect(paroleScene(rapide).alerte).toBe(phraseRythme([ecarts[0]]));
  // Un silence n’est pas un texte trop long : il ne se signale pas pendant qu’on écrit.
  expect(paroleScene(lente).alerte).toBe('');
});

test('une proposition ne s’affiche que si l’app vérifie elle-même qu’elle règle l’écart', () => {
  const bonne = [`(essoufflée) ${mots(12)}`, mots(12)];
  expect(lireRythme(repondre([{ n: 2, repliques: bonne }]), ecarts)).toEqual({ 2: bonne });
  for (const refusee of [
    [bonne[0]], // une réplique perdue change de personnage
    [`(essoufflée) ${mots(18)}`, mots(17)], // encore trop long
    [mots(12), mots(12)], // indication de jeu perdue
    [`(essoufflée) ${mots(1)}`, mots(20)], // l’écart est réglé, mais une réplique d’un seul mot est une autre remarque
    [bonne[0], 'Il dit "non" et part vite avec tout le monde ce soir.'], // guillemets qui cassent la réplique
    [bonne[0], `${mots(12)}\nRÉPLIQUE 3 — LINA : ajout`],
  ])
    expect(lireRythme(repondre([{ n: 2, repliques: refusee }]), ecarts)).toEqual({});
  // Une scène non demandée ne se laisse pas réécrire.
  expect(lireRythme(repondre([{ n: 1, repliques: [mots(12), mots(10)] }]), ecarts)).toEqual({});
  expect(() => lireRythme('Voici mes idées', ecarts)).toThrow('illisible');
});

test('la demande n’envoie que des répliques et des durées, jamais une image ni le reste du scénario', async () => {
  acp.mockResolvedValue({ data: repondre([]), cut: false });
  await proposerRythme(ecarts, film, new AbortController().signal);
  const { text, images } = acp.mock.calls[0][1];
  expect(images).toEqual([]);
  expect(text).not.toMatch(/Plan serré|pluie/);
  const { a_ajuster } = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1));
  expect(a_ajuster.map((s) => s.n)).toEqual([2, 3]);
  expect(a_ajuster[0].autour.avant).toEqual([mots(12), mots(10)]);
  // Une réponse coupée peut perdre une scène sans le dire.
  acp.mockResolvedValue({ data: repondre([]), cut: true });
  await expect(proposerRythme(ecarts, film, new AbortController().signal)).rejects.toThrow('incomplète');
});
