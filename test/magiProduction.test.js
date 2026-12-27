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
const reponse = (replique, images, voix = 'voix adulte femme, timbre chaud, débit rapide') => `IMAGES:
${images.map((i) => `@Image${i} = reference`).join('\n')}
VOICES: ${voix}
TIMELINE:
[0-6s] Close-up: "${replique}"
SOUND: room.
QUALITY: stable.`;
const scene1 = reponse('Ma robe ?! Qui a fait ça ?', [1, 2]);
const scene2 = reponse('Je n’ai rien vu.', [1, 2, 3, 4], 'voix adulte femme, timbre aigu');

beforeEach(async () => {
  records.clear();
  acp.mockReset();
  settings.botRefs = settings.continuity = true;
  settings.moteurVideo = 'wan';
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

test('la scène suivante connaît les plans déjà écrits, pour ne pas refaire le même plan fort', async () => {
  acp.mockResolvedValueOnce({ data: scene1.replace('Close-up', 'Slow-motion low angle'), cut: false });
  acp.mockResolvedValueOnce({ data: scene2, cut: false });
  await p.ecrireMagi([1, 2]);
  const [premier, second] = acp.mock.calls.map(([, { text }]) => JSON.parse(text.slice(text.lastIndexOf('\n{') + 1)));
  expect(premier).not.toHaveProperty('plans_precedents');
  expect(second.plans_precedents).toContain('Slow-motion low angle');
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

// Comme sous Electron, l'adresse d'une vidéo suit son contenu et survit à la réouverture du film.
const recevoir = (n, id) => {
  records.set(`media${p.full(`video:${n}`)}`, new Blob([id], { type: 'video/mp4' }));
  p.ready[`video:${n}`] = true;
  p.urls[`video:${n}`] = `/media/${id}`;
};

test('remplacer la vidéo de raccord périme le prompt suivant : une vidéo payante partirait sur l’ancienne vue', async () => {
  p.pkg.scenes[2].cont = 'MÊME DÉCOR QUE SCÈNE 2';
  recevoir(2, 'a');
  expect(await p.modifierMagi(3, 'Mon texte @Image1')).toBe('');
  expect(p.magiAJour(3)).toBe(true);
  // Relancer la vidéo 2 sans succès ne change pas la vue décrite.
  p.state.jobs['vid:2'] = { st: 'err', err: 'Refusée' };
  expect(p.magiAJour(3)).toBe(true);
  recevoir(2, 'b');
  expect(p.magiAJour(3)).toBe(false);
  expect(p.promptsManquants).toContain(3);
  expect(p.state.magi[3].texte).toBe('Mon texte @Image1');
  // Une vidéo écartée n'est plus envoyée : l'image de sa scène la remplace, le prompt décrit donc autre chose.
  recevoir(2, 'a');
  expect(p.magiAJour(3)).toBe(true);
  p.state.stale = { 'video:2': true };
  expect(p.magiAJour(3)).toBe(false);
  const images = await p.imagesMagi(3);
  expect(atob(images.at(-1).split(',')[1])).toBe('scene:2');
});

test('un prompt écrit d’après l’image, ou par une ancienne version, reste à jour quand la vidéo de raccord arrive', async () => {
  // Un lot écrit et fait payer tous les prompts avant la première vidéo : les périmer en route l'arrêterait à la scène 2.
  const image = (n) => [`raccord:${n}`, 1];
  const [, s2] = p.pkg.scenes;
  const source = JSON.stringify([s2.vid, s2.dur, [['scene:2', 1], ['char:MAELLE', 1], ['char:INES', 1], image(1)]]);
  p.state.magi = { 2: { texte: scene2, source } };
  await p.saveState();
  await p.open(p.pkg.id);
  expect(p.magiAJour(2)).toBe(true);
  recevoir(1, 'a');
  expect(p.magiAJour(2)).toBe(true);
  p.state.jobs['img:1'].at = 2;
  expect(p.magiAJour(2)).toBe(false);
});

test('le bouton du lot ne remplace jamais un texte corrigé à la main, seule la scène le peut', async () => {
  p.pkg.scenes[2].cont = 'MÊME DÉCOR QUE SCÈNE 2';
  recevoir(2, 'a');
  await p.modifierMagi(3, 'Mon texte @Image1');
  recevoir(2, 'b');
  await p.ecrireMagi([3]);
  expect(acp).not.toHaveBeenCalled();
  expect(p.state.magi[3].texte).toBe('Mon texte @Image1');
  expect(p.erreurMagi).toMatchObject({ n: 3, texte: expect.stringMatching(/à la main/) });
  acp.mockResolvedValueOnce({ data: 'illisible', cut: false });
  await p.ecrireMagi([3], true);
  expect(acp).toHaveBeenCalledTimes(1);
  // Une réponse refusée laisse aussi le texte en place.
  expect(p.state.magi[3].texte).toBe('Mon texte @Image1');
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

test('modifier les plans précédents périme le prompt suivant, même après réouverture, sans effacer le texte', async () => {
  acp.mockResolvedValueOnce({ data: scene1 }).mockResolvedValueOnce({ data: scene2 });
  await p.ecrireMagi([1, 2]);
  expect(p.magiAJour(2)).toBe(true);
  await p.modifierMagi(1, scene1.replace('Close-up', 'Zoom'));
  await p.open(p.pkg.id);
  expect(p.magiAJour(2)).toBe(false);
  expect(p.state.magi[2].texte).toBe(scene2);
});

test('une ancienne empreinte garde les plans du film ouvert, même après une retouche de la scène précédente', async () => {
  acp.mockResolvedValueOnce({ data: scene1 }).mockResolvedValueOnce({ data: scene2 });
  await p.ecrireMagi([1, 2]);
  const s = p.state.magi[2];
  s.source = JSON.stringify(JSON.parse(s.source).slice(0, 3));
  await p.saveState();
  await p.open(p.pkg.id);
  expect(p.magiAJour(2)).toBe(true);
  await p.modifierMagi(1, scene1.replace('Close-up', 'Zoom'));
  expect(p.magiAJour(2)).toBe(false);
});
