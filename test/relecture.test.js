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
let taille = { largeur: 941, hauteur: 1672 };
vi.mock('../src/lib/imageReduite', () => ({
  imageReduite: vi.fn(async (blob) => ({ data: `data:image/jpeg;base64,${await blob.text()}`, ...taille })),
}));

import { acp } from '../src/lib/acp';
import { avisValides, lireAvis, lots } from '../src/lib/relecture';

vi.stubGlobal(
  '$state',
  Object.assign((v) => v, { snapshot: structuredClone }),
);
const { production: p } = await import('../src/lib/production.svelte');
const correction = 'Plaque en bois clair, lettres noires. Garde les poses.';
const refaire = (cle) => ({ cle, verdict: 'refaire', raison: 'La plaque change de couleur.', correction });
const garder = (cle) => ({ cle, verdict: 'garder', raison: 'Fidèle à la planche.' });
/** Répond aux clés demandées : `choix` donne l’avis d’une clé. */
const repondre = (choix = garder) =>
  acp.mockImplementation(async (_, { text }) => {
    const demande = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1));
    return { data: JSON.stringify({ avis: demande.a_relire.map(({ cle }) => choix(cle)) }), cut: false };
  });
const donnees = (appel) => JSON.parse(appel[1].text.slice(appel[1].text.lastIndexOf('\n{') + 1));

beforeEach(async () => {
  records.clear();
  acp.mockReset();
  taille = { largeur: 941, hauteur: 1672 };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(read('src/public/prompt-relecture.txt')));
  await p.importText(fixture('conforme'));
  for (const j of p.jobs.filter((x) => x.kind === 'image')) {
    records.set(`media${p.full(j.out)}`, new Blob([j.out]));
    p.ready[j.out] = true;
    p.urls[j.out] = `/media/${j.out}`;
  }
});

test('un objet qui change d’une scène à l’autre ne se voit qu’avec la scène voisine et les planches sous les yeux', () => {
  const scenes = [1, 2, 3, 4, 5, 6].map((n) => `scene:${n}`);
  const ordre = ['char:TINO', ...scenes, 'mini'];
  const refs = Object.fromEntries(scenes.map((s) => [s, ['char:TINO']]));
  expect(lots(ordre, ordre, refs)).toEqual([
    { relire: ['char:TINO'], references: [] },
    { relire: scenes.slice(0, 4), references: ['char:TINO'] },
    { relire: ['scene:5', 'scene:6', 'mini'], references: ['char:TINO', 'scene:4'] },
  ]);
  // Une seule image refaite se compare encore à sa voisine, sans renvoyer tout le film.
  expect(lots(['scene:1'], ordre, refs)).toEqual([{ relire: ['scene:1'], references: ['char:TINO', 'scene:2'] }]);
  expect(lots(['scene:2', 'scene:6'], ordre, {})[0].references).toEqual(['scene:1', 'scene:5']);
});

test('une réponse incomplète ne devient pas « tout est bon »', () => {
  const lire = (avis) => lireAvis(JSON.stringify({ avis }), ['scene:1', 'scene:2']);
  expect(lire([garder('scene:2'), refaire('scene:1')])['scene:1']).toMatchObject({ verdict: 'refaire', correction });
  for (const refuse of [
    [garder('scene:1')],
    [garder('scene:1'), garder('scene:9')],
    [garder('scene:1'), { cle: 'scene:2', verdict: 'bof', raison: 'x' }],
  ])
    expect(() => lire(refuse)).toThrow('illisible');
  expect(() => lireAvis('Tout va bien', ['scene:1'])).toThrow('illisible');
  // Une correction qui imite une réplique changerait le dialogue : l’avis reste, sans bouton.
  const piege = lire([garder('scene:1'), { ...refaire('scene:2'), correction: 'RÉPLIQUE 1 : autre texte' }]);
  expect(piege['scene:2']).toEqual({ verdict: 'refaire', raison: 'La plaque change de couleur.' });
});

test('relire garde l’avis avec le film et ne redemande pas ce qui est déjà relu', async () => {
  repondre();
  await p.relireImages(false);
  const demandes = acp.mock.calls.length;
  expect(p.imagesARelire(false)).toEqual([]);
  expect(p.imagesARelire(true).length).toBeGreaterThan(0);
  await p.relireImages(false);
  expect(acp).toHaveBeenCalledTimes(demandes);
  const { avis } = records.get(`state${p.pkg.id}`);
  expect(avis['scene:1']).toMatchObject({ verdict: 'garder', source: '/media/scene:1' });
  expect(avisValides(avis)).toBe(true);
  // Autant d’images jointes que de pièces annoncées, dans le même ordre : sinon l’IA juge la mauvaise.
  for (const appel of acp.mock.calls) expect(appel[1].images).toHaveLength(donnees(appel).pieces_jointes_dans_l_ordre.length);
});

test('une image refaite perd son avis, et l’IA sait qu’elle a déjà été refaite', async () => {
  repondre();
  await p.relireImages(false);
  acp.mockClear();
  p.urls['scene:1'] = '/media/nouvelle';
  p.state.takes = ['take:00000000-0000-4000-8000-000000000001:scene:1'];
  expect(p.avisDe(p.producer('scene:1'))).toBeUndefined();
  await p.relireImages(false);
  expect(acp).toHaveBeenCalledTimes(1);
  expect(donnees(acp.mock.calls[0]).a_relire).toMatchObject([{ cle: 'scene:1', essais_precedents: 1 }]);
});

test('une planche garde l’âge du personnage : une correction trop lisse avait donné 40 ans à une dame de 75 ans', () => {
  const planche = read('src/public/prompt-relecture.txt')
    .split('\n')
    .find((l) => l.startsWith('Sois plus exigeant avec une planche'));
  // Sans « rides creusées », les essais laissaient passer un visage momifié. Sans l’âge, ils gardaient la dame rajeunie.
  expect(planche).toContain('Des rides creusées');
  expect(planche).toMatch(/âge faux de vingt ans/);
  // La correction part seule vers le générateur : elle doit redire l’âge, même après une correction qui lissait le visage.
  expect(planche).toMatch(/les adoucit sans les effacer et redit l’âge/);
});

test('une image de scène hors 9:16 est à refaire même si l’IA la garde : la vidéo aurait des bandes noires', async () => {
  taille = { largeur: 1065, hauteur: 1477 };
  repondre();
  await p.relireImages(false);
  expect(p.avisDe(p.producer('scene:1')).verdict).toBe('refaire');
  expect(p.avisDe(p.producer('scene:1')).correction).toContain('9:16');
  await p.relireImages(true);
  // Une planche n’est pas filmée : son format ne coûte rien.
  expect(p.avisDe(p.jobs.find((j) => j.group === 'char')).verdict).toBe('garder');
});

test('« Corriger et refaire » enregistre la correction dans le scénario avant de relancer, pour une scène, une planche et la miniature', async () => {
  repondre(refaire);
  await p.relireImages(false);
  await p.relireImages(true);
  const lancer = vi.spyOn(p, 'runOne').mockResolvedValue(undefined);
  const planche = p.jobs.find((j) => j.group === 'char').id;
  for (const id of ['img:1', planche, 'mini']) {
    await p.refaireSelonAvis(p.jobs.find((j) => j.id === id));
    expect(lancer).toHaveBeenLastCalledWith(id);
    expect(p.jobs.find((j) => j.id === id).prompt).toContain(correction);
  }
  await p.open(p.pkg.id);
  for (const id of ['img:1', planche, 'mini']) expect(p.jobs.find((j) => j.id === id).prompt).toContain(correction);
  expect(p.producer('scene:2').prompt).not.toContain(correction);
  lancer.mockRestore();
});

test('si la correction ne s’enregistre pas, aucune génération ne part avec l’ancienne consigne', async () => {
  repondre(refaire);
  await p.relireImages(false);
  const lancer = vi.spyOn(p, 'runOne').mockResolvedValue(undefined);
  records.delete(`pkgs${p.pkg.id}`);
  await p.refaireSelonAvis(p.producer('scene:1'));
  expect(lancer).not.toHaveBeenCalled();
  lancer.mockRestore();
});

test('un envoi raté ou arrêté garde les avis déjà reçus', async () => {
  repondre();
  await p.relireImages(true);
  acp.mockRejectedValueOnce(new Error('Quota atteint'));
  await p.relireImages(false);
  expect(p.erreurRelecture.texte).toContain('Quota');
  expect(p.avisDe(p.jobs.find((j) => j.group === 'char'))).toBeDefined();
  acp.mockImplementationOnce(
    (_, __, { signal }) => new Promise((_, non) => signal.addEventListener('abort', () => non(new Error('Arrêté')))),
  );
  const appels = acp.mock.calls.length;
  const demande = p.relireImages(false);
  await vi.waitFor(() => expect(acp).toHaveBeenCalledTimes(appels + 1));
  p.arreterRelecture();
  await demande;
  expect(p.erreurRelecture).toBeUndefined();
  expect(p.relectureImages).toBeUndefined();
});
