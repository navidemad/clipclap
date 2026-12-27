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

test('de plus près, les 16 vues couvrent le vide laissé entre deux vues de la première planche, sans sortir de la prise', () => {
  // Sur 15 s, la première planche saute une seconde entière entre deux vues : le défaut peut s’y trouver, d’un côté ou de l’autre.
  const large = visual.instantsVues(15);
  const pres = visual.instantsVues(15, large[7]);
  expect(pres).toHaveLength(16);
  expect(pres[0]).toBeCloseTo(large[6]);
  expect(pres[15]).toBeCloseTo(large[8]);
  // Une alerte sur la première ou la dernière vue ne demande jamais une image qui n’existe pas.
  expect(visual.instantsVues(6, 0)[0]).toBe(0);
  expect(visual.instantsVues(6, 6)[15]).toBeLessThan(6);
  const alerte = { t: 7, detail: 'La clé disparaît.' };
  expect(visual.visualPrompt('{}', [], pres, alerte)).toContain('vers 7,0 s : "La clé disparaît."');
  expect(visual.visualPrompt('{}', [], large)).not.toContain('première lecture');
});

test('regarder de plus près coûte une seule demande, sur clic, et garde l’alerte avec sa réponse', async () => {
  const alertes = [
    { t: 2, detail: 'Deux badges.' },
    { t: 4, detail: 'Main coupée.' },
  ];
  const run = vi.spyOn(visual, 'reviewTake').mockResolvedValueOnce(alertes);
  try {
    const v = new VisualReview();
    v.sync('film', [a]);
    v.start();
    await vi.waitFor(() => expect(v.results.a).toEqual(alertes));
    v.stop();
    expect(run).toHaveBeenCalledTimes(1);
    const pending = Promise.withResolvers();
    run.mockReturnValueOnce(pending.promise);
    // Un double clic ne doit pas compter deux fois dans le quota.
    const relecture = v.preciser(1, alertes[0]);
    await v.preciser(1, alertes[0]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][2]).toBe(alertes[0]);
    pending.resolve([{ t: 2.1, detail: 'Un second badge apparaît.' }]);
    await relecture;
    run.mockResolvedValueOnce([]);
    await v.preciser(1, alertes[1]);
    expect(v.results.a).toEqual([
      { t: 2.1, detail: 'Un second badge apparaît.', avis: 'confirmee' },
      { t: 4, detail: 'Main coupée.', avis: 'ecartee' },
    ]);
    // Une réponse déjà obtenue ne se redemande pas, et le contrôle automatique reste arrêté.
    await v.preciser(1, v.results.a[0]);
    expect(run).toHaveBeenCalledTimes(3);
    expect(v.enabled).toBe(false);
    // Une relecture en panne ne fait pas disparaître l’alerte.
    v.sync('film', [a, b]);
    v.results = { ...v.results, b: [{ t: 1, detail: 'Gant.' }] };
    run.mockRejectedValueOnce(new Error());
    await v.preciser(2, v.results.b[0]);
    expect(v.results.b).toEqual([{ t: 1, detail: 'Gant.' }]);
    expect(v.error).toContain('Scène 2');
  } finally {
    run.mockRestore();
  }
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
    // La passe est ponctuelle : les vidéos suivantes n’iront pas à l’IA sans un nouveau clic.
    expect(controle.enabled).toBe(false);
  } finally {
    review.mockRestore();
  }
});
