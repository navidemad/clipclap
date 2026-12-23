import { beforeEach, expect, test, vi } from 'vitest';
import { fixture, read } from './load';

const records = new Map();
const copy = (value) => (value instanceof Blob ? value : structuredClone(value));
vi.mock('../src/lib/db', () => ({
  deleteProject: vi.fn(),
  projectNameKey: (key) => `__name:${key}`,
  get: vi.fn(async (s, k) => copy(records.get(s + k))),
  put: vi.fn(async (s, k, v) => void records.set(s + k, copy(v))),
  commit: vi.fn(async (writes) => {
    for (const [s, k, v] of writes) records.set(s + k, copy(v));
  }),
  keys: vi.fn(async () => []),
}));
vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));
vi.mock('../src/lib/frames', () => ({ continuityFrame: vi.fn(async () => 'data:image/jpeg;base64,cmFjY29yZA==') }));

import { acp } from '../src/lib/acp';
import { settings } from '../src/lib/settings.svelte';

vi.stubGlobal(
  '$state',
  Object.assign((v) => v, { snapshot: structuredClone }),
);
const { production: p } = await import('../src/lib/production.svelte');
const reponse = (replique, images) => `IMAGES:
${images.map((i) => `@Image${i} = reference`).join('\n')}
TIMELINE:
[0-6s] Close-up: "${replique}"
SOUND: room.
QUALITY: stable.`;
const scene1 = reponse('Ma robe ?! Qui a fait ça ?', [1, 2]);
const scene2 = reponse('Je n’ai rien vu.', [1, 2, 3, 4]);

beforeEach(async () => {
  records.clear();
  acp.mockReset();
  settings.botRefs = settings.continuity = true;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(read('src/public/prompt-magi.txt')));
  await p.importText(fixture('conforme'));
  for (const j of p.jobs.filter((x) => x.kind === 'image')) {
    records.set(`media${p.full(j.out)}`, new Blob([j.out], { type: 'image/png' }));
    p.ready[j.out] = true;
    p.state.jobs[j.id] = { st: 'done', at: 1 };
  }
});

test('l’image de scène, les planches puis le raccord partent dans l’ordre annoncé', async () => {
  // Le réglage des planches concerne Grok : sans elles, Magi 2 perdrait les visages en changeant de plan.
  settings.botRefs = false;
  expect(p.referencesMagi(2).map((r) => r.cle)).toEqual(['scene:2', 'char:MAELLE', 'char:INES', 'raccord:1']);
  acp.mockResolvedValueOnce({ data: scene2, cut: false });
  await p.ecrireMagi([2]);
  const { images, text } = acp.mock.calls[0][1];
  expect(images.slice(0, 3).map((i) => atob(i.split(',')[1]))).toEqual(['scene:2', 'char:MAELLE', 'char:INES']);
  // Le clip de la scène 1 n'existe pas encore : son image de départ sert de raccord.
  expect(atob(images[3].split(',')[1])).toBe('scene:1');
  expect(text).toContain('@Image4 : image de raccord, scène 1');
  expect(p.magiAJour(2)).toBe(true);
  // Rouvrir le film garde le prompt.
  await p.open(p.pkg.id);
  expect(p.state.magi[2].texte).toBe(scene2);
});

test('un prompt écrit avant un changement d’image ou de réplique reste lisible, mais périmé', async () => {
  acp.mockResolvedValueOnce({ data: scene1, cut: false });
  await p.ecrireMagi([1]);
  expect(p.magiAJour(1)).toBe(true);
  p.state.jobs['img:1'].at = 2;
  expect(p.magiAJour(1)).toBe(false);
  expect(p.state.magi[1].texte).toBe(scene1);
  p.state.jobs['img:1'].at = 1;
  p.pkg.scenes[0].vid += ' ';
  expect(p.magiAJour(1)).toBe(false);
  // Une retouche à la main vaut accord sur la scène actuelle.
  expect(await p.modifierMagi(1, 'Mon texte @Image3')).toMatch(/@Image3/);
  expect(await p.modifierMagi(1, 'Mon texte @Image1')).toBe('');
  expect(p.magiAJour(1)).toBe(true);
  expect(p.state.magi[1].modifie).toBe(true);
});

test('une image manquante bloque l’écriture avant de consommer l’abonnement', async () => {
  p.ready['char:MAELLE'] = false;
  expect(p.attenteMagi(1)).toMatch(/planche : Maëlle/);
  await p.ecrireMagi([1]);
  expect(acp).not.toHaveBeenCalled();
  expect(p.erreurMagi.texte).toMatch(/planche/);
});

test('une réponse fautive s’arrête à sa scène et garde les prompts déjà reçus', async () => {
  acp.mockResolvedValueOnce({ data: scene1, cut: false }).mockResolvedValueOnce({ data: scene1, cut: false });
  await p.ecrireMagi([1, 2, 3]);
  expect(acp).toHaveBeenCalledTimes(2);
  expect(p.state.magi[1].texte).toBe(scene1);
  expect(p.state.magi[2]).toBeUndefined();
  expect(p.erreurMagi).toMatchObject({ n: 2 });
  expect(p.ecritureMagi).toBeUndefined();
});

test('arrêter l’écriture ne laisse ni erreur ni texte tardif', async () => {
  acp.mockImplementationOnce(
    (_agent, _action, { signal }) => new Promise((_ok, non) => signal.addEventListener('abort', () => non(new Error('Arrêté')))),
  );
  const ecriture = p.ecrireMagi([1]);
  await vi.waitFor(() => expect(acp).toHaveBeenCalled());
  p.arreterMagi();
  await ecriture;
  expect(p.state.magi).toBeUndefined();
  expect(p.erreurMagi).toBeUndefined();
});

test('la réponse d’un film quitté ne s’enregistre pas sur le film ouvert ensuite', async () => {
  let repondre;
  acp.mockReturnValueOnce(new Promise((ok) => (repondre = ok)));
  const ecriture = p.ecrireMagi([1]);
  await vi.waitFor(() => expect(acp).toHaveBeenCalled());
  const ancien = p.pkg.id;
  await p.importText(fixture('conforme'));
  // Même scénario, mêmes images : seul l’identifiant du film distingue les deux.
  for (const j of p.jobs.filter((x) => x.kind === 'image')) p.state.jobs[j.id] = { st: 'done', at: 1 };
  repondre({ data: scene1, cut: false });
  await ecriture;
  expect(p.state.magi).toBeUndefined();
  expect(records.get('state' + ancien)?.magi).toBeUndefined();
});
