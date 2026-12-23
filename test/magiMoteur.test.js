import { beforeEach, expect, test, vi } from 'vitest';
import { fixture } from './load';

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
vi.mock('../src/lib/acpMedia', () => ({ codex: vi.fn(), grok: vi.fn() }));
vi.mock('../src/lib/magiMedia', () => ({ magi: vi.fn() }));
vi.mock('../src/lib/frames', () => ({ continuityFrame: vi.fn(async () => 'data:image/jpeg;base64,cmFjY29yZA==') }));
vi.mock('../src/lib/media', () => ({ validateMedia: vi.fn(async () => 6), mediaResponse: vi.fn(async () => new Blob(['grok'])) }));

import { grok } from '../src/lib/acpMedia';
import { magi } from '../src/lib/magiMedia';
import { settings } from '../src/lib/settings.svelte';

vi.stubGlobal(
  '$state',
  Object.assign((v) => v, { snapshot: structuredClone }),
);
const { production: p } = await import('../src/lib/production.svelte');
const video = { ok: true, results: [{ blob: new Blob(['magi'], { type: 'video/mp4' }) }], usd: 0.48 };

beforeEach(async () => {
  records.clear();
  grok.mockReset();
  magi.mockReset().mockResolvedValue(video);
  settings.moteurVideo = 'wan';
  p.aConfirmer = undefined;
  await p.importText(fixture('conforme'));
  for (const j of p.jobs.filter((x) => x.kind === 'image')) {
    records.set(`media${p.full(j.out)}`, new Blob([j.out], { type: 'image/png' }));
    p.ready[j.out] = true;
    p.state.jobs[j.id] = { st: 'done', at: 1 };
  }
  p.state.imagesApproved = true;
  for (const n of [1, 2, 3]) await p.modifierMagi(n, `Prompt ${n} @Image1`);
  p.saveFile = async () => {};
});

test('aucune vidéo payante ne part sans un prix confirmé, pour une scène comme pour le lot', async () => {
  await p.runOne('vid:1');
  expect(p.aConfirmer.taches.map((j) => j.id)).toEqual(['vid:1']);
  await p.runStep(3);
  expect(p.aConfirmer.taches.map((j) => j.id)).toEqual(['vid:1', 'vid:2', 'vid:3']);
  expect(magi).not.toHaveBeenCalled();
  expect(grok).not.toHaveBeenCalled();
  await p.aConfirmer.lancer({ moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48, 'vid:2': 0.48, 'vid:3': 0.8 } });
  expect(magi.mock.calls.map(([c]) => [c.prompt, c.prix])).toEqual([
    ['Prompt 1 @Image1', 0.48],
    ['Prompt 2 @Image1', 0.48],
    ['Prompt 3 @Image1', 0.8],
  ]);
  expect(grok).not.toHaveBeenCalled();
});

test('sans prompt à jour, rien n’est proposé au paiement', async () => {
  delete p.state.magi[2];
  await p.runStep(3);
  await p.runOne('vid:2');
  expect(p.aConfirmer).toBeUndefined();
  expect(p.promptsManquants).toEqual([2]);
  expect(p.blockedJob(p.producer('video:2'))).toMatch(/prompt Higgsfield/);
});

test('un ordre confirmé garde son moteur même si le réglage change avant son tour', async () => {
  settings.moteurVideo = 'magi';
  settings.definitionWan = '480p';
  await p.runOne('vid:1', { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48 } });
  // Le prix accepté était celui d’Happy Wan : l’envoyer à Magi 2 facturerait autre chose.
  expect(magi.mock.calls.map(([c]) => [c.modele, c.definition])).toEqual([['wan', '720p']]);
  expect(grok).not.toHaveBeenCalled();
  expect(p.state.bilan.demandes).toMatchObject([{ moteur: 'wan' }]);
  expect(p.origine(p.producer('video:1'))).toBe('Happy Wan');
});

test('une demande partie chez Grok se récupère chez Grok après le passage à Happy Wan', async () => {
  p.state.jobs['vid:1'] = { st: 'err', err: 'Délai', sent: 1, pendingResult: true, request: { id: 'ancienne' } };
  grok.mockResolvedValue({ ok: true, results: [{ url: 'data:video/mp4;base64,' }] });
  await p.collectOne('vid:1');
  expect(grok).toHaveBeenCalledWith({ cmd: 'collect', requestId: 'ancienne' }, expect.anything(), expect.anything());
  expect(magi).not.toHaveBeenCalled();
});

test('un échec d’Happy Wan arrête le lot sans basculer sur Grok', async () => {
  magi.mockResolvedValue({ ok: false, submitted: false, error: 'Higgsfield a refusé le contenu de cette scène.' });
  await p.runStep(3, { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48, 'vid:2': 0.48, 'vid:3': 0.48 } });
  expect(magi).toHaveBeenCalledTimes(1);
  expect(grok).not.toHaveBeenCalled();
  // Ni demande à récupérer, ni dépense : Higgsfield ne facture pas un échec.
  expect(p.state.jobs['vid:1'].pendingResult).toBeUndefined();
  expect(p.state.bilan.demandes).toEqual([]);
});

test('une vidéo en retard garde son identifiant et se récupère sans second paiement', async () => {
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (15 min)' });
  await p.runOne('vid:1', { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48 } });
  const id = magi.mock.calls[0][0].requestId;
  await p.open(p.pkg.id);
  expect(p.state.jobs['vid:1']).toMatchObject({ pendingResult: true, request: { id, moteur: 'wan' } });
  settings.moteurVideo = 'grok';
  await p.collectOne('vid:1');
  expect(magi.mock.calls[1][0]).toEqual({ cmd: 'collect', requestId: id });
  expect(p.ready['video:1']).toBe(true);
  expect(p.state.bilan.demandes).toMatchObject([{ moteur: 'wan', usd: 0.48 }]);
});

test('un échec appris à la récupération libère la scène et annule la dépense du bilan', async () => {
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (15 min)' });
  await p.runOne('vid:1', { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48 } });
  magi.mockResolvedValueOnce({ ok: false, submitted: false, error: 'Higgsfield n’a pas réussi cette vidéo.' });
  await p.collectOne('vid:1');
  expect(p.awaitingResult(p.producer('video:1'))).toBeFalsy();
  expect(p.state.bilan.demandes[0].usd).toBe(0);
});

test('avec Grok, le prompt, les fichiers et le lancement restent ceux d’avant', async () => {
  settings.moteurVideo = 'grok';
  grok.mockResolvedValue({ ok: true, results: [{ url: 'data:video/mp4;base64,' }] });
  await p.runOne('vid:1');
  expect(p.aConfirmer).toBeUndefined();
  expect(grok.mock.calls[0][0].prompt).toBe(p.producer('video:1').prompt);
  expect(grok.mock.calls[0][0].files.map((f) => f.name)).toEqual(['scene-1.png', 'char-maelle.png']);
  expect(magi).not.toHaveBeenCalled();
});
