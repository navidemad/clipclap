import { beforeEach, describe, expect, test, vi } from 'vitest';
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
  // Trois affiches à départager restent ensemble, même si une scène laissait de la place.
  expect(lots(['scene:5', 'mini', 'mini:2', 'mini:3'], ordre, {}).map((l) => l.relire)).toEqual([
    ['scene:5'],
    ['mini', 'mini:2', 'mini:3'],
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
  await p.relireImages('film');
  const demandes = acp.mock.calls.length;
  expect(p.imagesARelire('film')).toEqual([]);
  expect(p.imagesARelire('planches').length).toBeGreaterThan(0);
  await p.relireImages('film');
  expect(acp).toHaveBeenCalledTimes(demandes);
  const { avis } = records.get(`state${p.pkg.id}`);
  expect(avis['scene:1']).toMatchObject({ verdict: 'garder', source: '/media/scene:1' });
  expect(avisValides(avis)).toBe(true);
  // Autant d’images jointes que de pièces annoncées, dans le même ordre : sinon l’IA juge la mauvaise.
  for (const appel of acp.mock.calls) expect(appel[1].images).toHaveLength(donnees(appel).pieces_jointes_dans_l_ordre.length);
});

test('une image refaite perd son avis, et l’IA sait qu’elle a déjà été refaite', async () => {
  repondre();
  await p.relireImages('film');
  acp.mockClear();
  p.urls['scene:1'] = '/media/nouvelle';
  p.state.takes = ['take:00000000-0000-4000-8000-000000000001:scene:1'];
  expect(p.avisDe(p.producer('scene:1'))).toBeUndefined();
  await p.relireImages('film');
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
  await p.relireImages('film');
  expect(p.avisDe(p.producer('scene:1')).verdict).toBe('refaire');
  expect(p.avisDe(p.producer('scene:1')).correction).toContain('9:16');
  await p.relireImages('planches');
  // Une planche n’est pas filmée : son format ne coûte rien.
  expect(p.avisDe(p.jobs.find((j) => j.group === 'char')).verdict).toBe('garder');
});

test('« Corriger et refaire » enregistre la correction dans le scénario avant de relancer, pour une scène, une planche et la miniature', async () => {
  repondre(refaire);
  await p.relireImages('film');
  await p.relireImages('planches');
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
  await p.relireImages('film');
  const lancer = vi.spyOn(p, 'runOne').mockResolvedValue(undefined);
  records.delete(`pkgs${p.pkg.id}`);
  await p.refaireSelonAvis(p.producer('scene:1'));
  expect(lancer).not.toHaveBeenCalled();
  lancer.mockRestore();
});

test('un envoi raté ou arrêté garde les avis déjà reçus', async () => {
  repondre();
  await p.relireImages('planches');
  acp.mockRejectedValueOnce(new Error('Quota atteint'));
  await p.relireImages('film');
  expect(p.erreurRelecture.texte).toContain('Quota');
  expect(p.avisDe(p.jobs.find((j) => j.group === 'char'))).toBeDefined();
  acp.mockImplementationOnce(
    (_, __, { signal }) => new Promise((_, non) => signal.addEventListener('abort', () => non(new Error('Arrêté')))),
  );
  const appels = acp.mock.calls.length;
  const demande = p.relireImages('film');
  await vi.waitFor(() => expect(acp).toHaveBeenCalledTimes(appels + 1));
  p.arreterRelecture();
  await demande;
  expect(p.erreurRelecture).toBeUndefined();
  expect(p.relectureImages).toBeUndefined();
});

describe('trois miniatures à départager', () => {
  const idees = 'la clé brisée.\nAffiche 1 : Clé géante.\nAffiche 2 : Serrure en larmes.\nAffiche 3 : Pluie de clés.\n';
  const conseiller = (cle, choix = garder) =>
    acp.mockImplementation(async (_, { text }) => {
      const { a_relire } = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1));
      return { data: JSON.stringify({ avis: a_relire.map((x) => choix(x.cle)), preferee: { cle, raison: 'On lit le titre en petit.' } }) };
    });
  const recevoir = (out, version = '') => {
    records.set(`media${p.full(out)}`, new Blob([out + version]));
    p.ready[out] = true;
    p.urls[out] = `/media/${out}${version}`;
  };
  beforeEach(async () => {
    await p.importText(fixture('miniature').replace('la clé brisée.\n', idees));
    for (const j of p.jobs.filter((x) => x.kind === 'image')) recevoir(j.out);
  });

  test('une seule demande montre les trois affiches, et le conseil reste avec le film', async () => {
    conseiller('mini:2');
    await p.relireImages('miniatures');
    expect(acp).toHaveBeenCalledTimes(1);
    const demande = donnees(acp.mock.calls[0]);
    // Jugées séparément ou mêlées aux scènes, elles ne pourraient pas être comparées.
    expect(demande.a_relire.map((x) => x.cle)).toEqual(['mini', 'mini:2', 'mini:3']);
    expect(demande.a_departager).toEqual(['mini', 'mini:2', 'mini:3']);
    expect(p.miniatureConseillee).toMatchObject({ preferee: 'mini:2', raison: 'On lit le titre en petit.' });
    expect(avisValides(records.get(`state${p.pkg.id}`).avis)).toBe(true);
    expect(p.imagesARelire('miniatures')).toEqual([]);
  });

  test('refaire une affiche périme le conseil : toutes se comparent de nouveau, sans rejuger les autres', async () => {
    conseiller('mini:2');
    await p.relireImages('miniatures');
    recevoir('mini:3', '-b');
    expect(p.miniatureConseillee).toBeUndefined();
    conseiller('mini:3', refaire);
    await p.relireImages('miniatures');
    expect(donnees(acp.mock.calls[1]).a_departager).toHaveLength(3);
    expect(p.miniatureConseillee.preferee).toBe('mini:3');
    expect(p.avisDe(p.producer('mini')).verdict).toBe('garder');
    expect(p.avisDe(p.producer('mini:3')).verdict).toBe('refaire');
  });

  test('un conseil absent ou pour une autre image est refusé, jamais remplacé par la première affiche', async () => {
    for (const cle of [undefined, 'scene:1']) {
      conseiller(cle);
      await p.relireImages('miniatures');
      expect(p.erreurRelecture.texte).toContain('illisible');
      expect(p.miniatureConseillee).toBeUndefined();
    }
  });

  test('une affiche seule se relit sans départage', async () => {
    for (const out of ['mini:2', 'mini:3']) p.ready[out] = false;
    repondre();
    await p.relireImages('miniatures');
    expect(donnees(acp.mock.calls[0])).not.toHaveProperty('a_departager');
    expect(p.avisDe(p.producer('mini')).verdict).toBe('garder');
  });

  test('l’affiche choisie garde son avis : la relire une seconde fois compterait dans l’abonnement', async () => {
    conseiller('mini:2');
    await p.relireImages('miniatures');
    await p.choisirMiniature(2);
    expect(p.state.avis.mini).toMatchObject({ source: '/media/mini:2', verdict: 'garder' });
  });
});
