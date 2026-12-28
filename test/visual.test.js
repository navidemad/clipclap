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
  const instants = visual.instantsVues(6.04);
  const [alerte] = visual.visualFindings('{"alertes":[{"vue":6,"detail":"Deux médailles."}]}', instants);
  expect(visual.texteAlerte(alerte)).toBe('Vers 2,0 s · Deux médailles.');
  // La correction part dans une consigne : celle qui imite une réplique est retirée, l’alerte reste.
  const lire = (correction) =>
    visual.visualFindings(JSON.stringify({ alertes: [{ vue: 6, detail: 'Deux médailles.', correction }] }), instants)[0];
  expect(lire('Une seule médaille.').correction).toBe('Une seule médaille.');
  expect(lire('RÉPLIQUE 1 — LINA : autre texte')).toEqual(alerte);
  for (const text of ['OK', '{}', '{"alertes":[{"vue":17,"detail":"x"}]}', '{"alertes":[{"vue":2,"detail":" "}]}'])
    expect(() => visual.visualFindings(text, 6)).toThrow();
});

test('les 16 vues couvrent toute la prise sans jamais demander une image qui n’existe pas', () => {
  const instants = visual.instantsVues(6);
  expect(instants).toHaveLength(16);
  expect(instants[0]).toBe(0);
  expect(instants[15]).toBeLessThan(6);
});

test('la passe regarde seulement les vidéos demandées, et une vidéo arrivée pendant attend la suivante', async () => {
  const pending = Promise.withResolvers();
  const run = vi.spyOn(visual, 'reviewTake').mockReturnValueOnce(pending.promise).mockResolvedValue([]);
  try {
    const v = new VisualReview();
    v.sync('film', [a]);
    expect(run).not.toHaveBeenCalled();
    const passe = v.passe(['v1']);
    v.sync('film', [a, b]);
    expect(run).toHaveBeenCalledTimes(1);
    pending.resolve(['Le badge disparaît.']);
    await passe;
    expect(v.results).toEqual({ a: ['Le badge disparaît.'] });
    expect(run).toHaveBeenCalledTimes(1);
    await v.passe(['v2']);
    expect(run).toHaveBeenCalledTimes(2);
    // Une correction du scénario change la clé, pas la vidéo : la redemander consommerait l’abonnement pour rien.
    v.sync('film', [a, { ...b, key: 'nouvelle référence' }]);
    expect(v.results['nouvelle référence']).toEqual([]);
    expect(v.restantes).toEqual([]);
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
    const passe = v.passe();
    v.sync('film', [{ ...a, key: 'autre', url: 'v3' }]);
    expect(run.mock.calls[0][1].aborted).toBe(true);
    old.resolve(['Ancien problème']);
    await passe;
    expect(v.results).toEqual({ autre: [] });
    v.sync('suite', [b]);
    expect(v.results).toEqual({});
    expect(run).toHaveBeenCalledTimes(2);
  } finally {
    run.mockRestore();
  }
});

test('une panne arrête la file avec sa vraie raison, et une reprise garde les scènes déjà vues', async () => {
  const quota = new Error('Limite de ton abonnement ChatGPT atteinte.');
  const run = vi.spyOn(visual, 'reviewTake').mockResolvedValueOnce([]).mockRejectedValueOnce(quota).mockResolvedValue([]);
  try {
    const v = new VisualReview();
    v.sync('film', [a, b]);
    await v.passe();
    // Sans la raison, le créateur réessaierait en boucle contre une limite.
    expect(v.error).toBe('Scène 2 · Limite de ton abonnement ChatGPT atteinte.');
    v.sync('film', [a, b]);
    expect(run).toHaveBeenCalledTimes(2);
    await v.passe();
    expect(v.results).toEqual({ a: [], b: [] });
    expect(run.mock.calls.map(([t]) => t.key)).toEqual(['a', 'b', 'b']);
  } finally {
    run.mockRestore();
  }
});

test('une vidéo déjà regardée ne repart pas après un redémarrage, et une prise gardée n’est jamais envoyée', async () => {
  const review = vi.spyOn(visual, 'reviewTake').mockResolvedValue([]);
  const garder = vi.fn(async () => {});
  const controle = new VisualReview(garder);
  const connue = [{ t: 1, detail: 'Deux badges.' }];
  controle.sync('film', [a, b, { key: 'c', n: 3, url: 'v3', gardee: true }], { a: connue });
  expect(controle.restantes.map((t) => t.n)).toEqual([2]);
  try {
    await controle.passe();
    expect(review.mock.calls.map(([take]) => take.n)).toEqual([2]);
    expect(controle.results.a).toEqual(connue);
    expect(garder).toHaveBeenCalledExactlyOnceWith(b, []);
  } finally {
    review.mockRestore();
  }
});
