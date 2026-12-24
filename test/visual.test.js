import { expect, test, vi } from 'vitest';
import * as visual from '../src/lib/visual';
import { VisualReview } from '../src/lib/visual.svelte';

const a = { key: 'a', n: 1, url: 'v1' },
  b = { key: 'b', n: 2, url: 'v2' };

test('le contrôle suit le geste adapté, même si deux scènes utilisent le même fichier et que la source TikTok change', () => {
  const pkg = {
    id: 'film',
    chars: [],
    scenes: [
      { n: 4, cont: '', change: 'Elle ouvre le sac.', raccords: [{ nom: 'sac', debut: 'fermé', fin: 'ouvert' }] },
      {
        n: 2,
        cont: 'Même décor que scène 4',
        change: 'Il récupère la clé.',
        raccords: [{ nom: 'sac', principal: true, debut: 'fermé', fin: 'vide' }],
      },
    ],
    origin: 'https://www.tiktok.com/@demo/video/1',
    transcript: 'Le coffre brûle.',
  };
  const urls = { 'video:2': 'même', 'video:4': 'même', 'scene:2': 'départ' };
  const [first, second] = visual.visualTakes(pkg, urls, urls);
  expect(first.key).not.toBe(second.key);
  expect(second).toMatchObject({ reference: 'départ', previous: 'même' });
  expect(JSON.parse(second.story)).toMatchObject({
    action: 'Il récupère la clé.',
    raccord: { fin_precedente: 'ouvert', debut: 'fermé', fin: 'vide' },
  });
  expect(second.story).not.toMatch(/tiktok|coffre/);
  expect(visual.visualTakes(pkg, urls, { 'video:2': true })[0].previous).toBeUndefined();
});

test('la vue signalée donne un repère dans la durée reçue, une réponse illisible ne valide jamais la vidéo', () => {
  expect(visual.visualFindings('{"alertes":[{"vue":6,"detail":"Deux médailles."}]}', 6.04)).toEqual(['Vers 2,0 s · Deux médailles.']);
  for (const text of ['OK', '{}', '{"alertes":[{"vue":17,"detail":"x"}]}', '{"alertes":[{"vue":2,"detail":" "}]}'])
    expect(() => visual.visualFindings(text, 6)).toThrow();
});

test('une seule demande par prise après activation, y compris si une nouvelle vidéo arrive pendant le contrôle', async () => {
  const pending = Promise.withResolvers();
  const run = vi.spyOn(visual, 'reviewTake').mockReturnValueOnce(pending.promise).mockResolvedValue([]);
  try {
    const v = new VisualReview();
    v.sync('film', [a]);
    expect(run).not.toHaveBeenCalled();
    v.start();
    v.sync('film', [a, b]);
    expect(run).toHaveBeenCalledTimes(1);
    pending.resolve(['Le badge disparaît.']);
    await vi.waitFor(() => expect(v.results).toEqual({ a: ['Le badge disparaît.'], b: [] }));
    v.sync('film', [a, b]);
    v.sync('film', [a, { ...b, key: 'nouvelle référence' }]);
    expect(v.enabled).toBe(false);
    expect(run).toHaveBeenCalledTimes(2);
    expect(v.results).toEqual({ a: ['Le badge disparaît.'] });
  } finally {
    run.mockRestore();
  }
});

test('un résultat tardif après remplacement ne pollue ni la nouvelle prise ni le film suivant', async () => {
  const old = Promise.withResolvers();
  const run = vi.spyOn(visual, 'reviewTake').mockReturnValueOnce(old.promise).mockResolvedValue([]);
  try {
    const v = new VisualReview();
    v.sync('film', [a]);
    v.start();
    v.sync('film', [{ ...a, key: 'autre', url: 'v3' }]);
    expect(run.mock.calls[0][1].aborted).toBe(true);
    old.resolve(['Ancien problème']);
    await vi.waitFor(() => expect(v.results).toEqual({ autre: [] }));
    v.sync('suite', [b]);
    expect(v.enabled).toBe(false);
    expect(v.results).toEqual({});
    expect(run).toHaveBeenCalledTimes(2);
  } finally {
    run.mockRestore();
  }
});

test('une panne arrête la file, une reprise explicite conserve les scènes déjà contrôlées', async () => {
  const run = vi.spyOn(visual, 'reviewTake').mockResolvedValueOnce([]).mockRejectedValueOnce(new Error()).mockResolvedValue([]);
  try {
    const v = new VisualReview();
    v.sync('film', [a, b]);
    v.start();
    await vi.waitFor(() => expect(v.error).toContain('Scène 2'));
    v.sync('film', [a, b]);
    expect(run).toHaveBeenCalledTimes(2);
    v.start();
    await vi.waitFor(() => expect(v.results).toEqual({ a: [], b: [] }));
    expect(run.mock.calls.map(([t]) => t.key)).toEqual(['a', 'b', 'b']);
  } finally {
    run.mockRestore();
  }
});
