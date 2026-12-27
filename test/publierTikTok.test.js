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

import { acp } from '../src/lib/acp';
import { lireHashtags, lirePublication, textePublication } from '../src/lib/publication';

vi.stubGlobal(
  '$state',
  Object.assign((v) => v, { snapshot: structuredClone }),
);
const { production: p } = await import('../src/lib/production.svelte');
const recu = { description: 'Viré parce qu’il répare trop bien 🍋 Tu paierais ?', hashtags: ['garagedetino', 'animation'] };

beforeEach(async () => {
  records.clear();
  acp.mockReset();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(read('src/public/prompt-publication.txt')));
  await p.importText(fixture('conforme'));
});

test('le texte copié se colle d’un coup dans TikTok, qui n’a qu’un champ pour la description et les hashtags', () => {
  expect(textePublication(recu)).toBe(`${recu.description}\n\n#garagedetino #animation`);
  expect(textePublication({ description: '', hashtags: ['ia'] })).toBe('#ia');
});

test('les hashtags tapés à la main restent valables : accents gardés, doublons retirés, cinq au plus', () => {
  expect(lireHashtags('#Série, mécano #série ia')).toEqual(['Série', 'mécano', 'ia']);
  expect(lireHashtags('a b c d e f')).toHaveLength(5);
});

test('une réponse de l’IA hors format ne devient jamais un texte à publier', () => {
  const lire = (r) => lirePublication(typeof r === 'string' ? r : JSON.stringify(r));
  expect(lire(`\`\`\`json\n${JSON.stringify(recu)}\n\`\`\``)).toEqual(recu);
  // Un hashtag en deux mots se couperait après l’espace dans TikTok.
  expect(lire({ ...recu, hashtags: ['#garage de Tino'] }).hashtags).toEqual(['garagedeTino']);
  for (const refuse of [
    'Voici ton texte',
    {},
    { ...recu, description: ' ' },
    { ...recu, hashtags: [] },
    { ...recu, description: 'a'.repeat(2001) },
  ])
    expect(() => lire(refuse)).toThrow('illisible');
});

test('le texte écrit reste avec le film après réouverture, et une correction à la main est signalée', async () => {
  acp.mockResolvedValueOnce({ data: JSON.stringify(recu), cut: false });
  await p.ecrirePublication();
  const { text, images } = acp.mock.calls[0][1];
  // Les prompts des images et des vidéos n’ont rien à faire dans cette demande.
  expect(Object.keys(JSON.parse(text.slice(text.lastIndexOf('\n{') + 1)).scenes[0])).toEqual(['titre', 'change', 'repliques']);
  expect(images).toEqual([]);
  expect(text).not.toContain('Histoire cumulée');
  await p.open(p.pkg.id);
  expect(p.state.publication).toEqual(recu);
  expect(await p.modifierPublication({ ...recu, description: 'À moi' })).toBe('');
  await p.open(p.pkg.id);
  expect(p.state.publication).toEqual({ ...recu, description: 'À moi', modifie: true });
});

test('une écriture ratée ou arrêtée garde le texte précédent', async () => {
  p.state.publication = recu;
  acp.mockResolvedValueOnce({ data: JSON.stringify({ ...recu, description: 'Coupé' }), cut: true });
  await p.ecrirePublication();
  expect(p.erreurPublication.texte).toContain('incomplet');
  acp.mockImplementationOnce(
    (_, __, { signal }) => new Promise((_, non) => signal.addEventListener('abort', () => non(new Error('Arrêté')))),
  );
  const demande = p.ecrirePublication();
  await vi.waitFor(() => expect(acp).toHaveBeenCalledTimes(2));
  p.arreterPublication();
  await demande;
  expect(p.erreurPublication).toBeUndefined();
  expect(p.ecriturePublication).toBeUndefined();
  expect(p.state.publication).toEqual(recu);
});
