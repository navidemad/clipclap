import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const records = new Map();
const copy = (value) => (value instanceof Blob ? value : structuredClone(value));
vi.mock('../src/lib/db', () => ({
  openDB: () => new Promise(() => {}),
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
vi.mock('../src/lib/imageReduite', () => ({
  imageReduite: vi.fn(async (blob) => ({ data: `data:image/jpeg;base64,${await blob.text()}`, largeur: 941, hauteur: 1672 })),
}));

import App from '../src/components/App.svelte';
import CreateView from '../src/components/CreateView.svelte';
import { acp } from '../src/lib/acp';
import { draft } from '../src/lib/draft.svelte';
import { issue } from '../src/lib/feedback.svelte';
import { production as p } from '../src/lib/production.svelte';
import { avisArret } from '../src/lib/relecture';
import { fixture } from './load';

const laisser = () => new Promise((ok) => setTimeout(ok, 20));
const HISTOIRE = JSON.stringify({ verdict: 'prete', avis: 'Tout tient.', points: [] });
/** Demandes de relecture reçues, sans clic : « histoire », ou les images envoyées. */
let relues;
let repondre;
let montes;
const ouvrir = (composant, props = {}) => {
  const target = document.body.appendChild(document.createElement('div'));
  montes.push(mount(composant, { target, props }));
  return target;
};

beforeEach(() => {
  records.clear();
  relues = [];
  montes = [];
  repondre = (data) => ({ data, cut: false });
  vi.spyOn(globalThis, 'fetch').mockImplementation(
    async (url) => new Response(String(url).includes('histoire') ? 'RELIRE HISTOIRE' : 'Consigne'),
  );
  acp.mockReset();
  acp.mockImplementation(async (_, { text }, { signal }) => {
    if (text.includes('"a_relire"')) {
      const cles = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1)).a_relire.map((x) => x.cle);
      relues.push(cles);
      return repondre(JSON.stringify({ avis: cles.map((cle) => ({ cle, verdict: 'garder', raison: 'Fidèle.' })) }), signal);
    }
    if (!text.startsWith('RELIRE HISTOIRE')) return { data: `Nimbora trouve la clé n° ${++histoires}.`, cut: false };
    relues.push('histoire');
    return repondre(HISTOIRE, signal);
  });
  essai++;
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => adresses.get(blob) ?? 'blob:autre');
  draft.reset();
  issue.text = '';
});
afterEach(async () => {
  for (const app of montes) await unmount(app);
  document.body.replaceChildren();
  p.arreterRelecture();
  await vi.waitFor(() => expect(p.relectureImages).toBeUndefined());
  p.running = false;
  p.erreurRelecture = undefined;
  p.conn.gpt = p.conn.claude = 'unknown';
  await p.open(null);
  draft.reset();
  vi.restoreAllMocks();
});

const adapter = async () => {
  draft.d.transcript = 'Qui a pris la clé ?';
  await draft.startAdaptation();
};
const enAttente = () => {
  let finir;
  repondre = (data, signal) =>
    new Promise((ok, non) => {
      finir = () => ok({ data, cut: false });
      signal.addEventListener('abort', () => non(new Error('Arrêté')));
    });
  return () => finir();
};

test('l’histoire se relit seule, une fois : relire aussi chaque modification pousserait à retoucher sans fin', async () => {
  ouvrir(App);
  await adapter();
  await vi.waitFor(() => expect(draft.relecture).toEqual({ avis: 'Tout tient.', retouches: [] }));
  await draft.askChange('Change la fin');
  await laisser();
  expect(relues).toEqual(['histoire']);
  // Le bouton reste pour qui veut un second avis.
  await draft.relire();
  expect(relues).toEqual(['histoire', 'histoire']);
});

test('rouvrir un ancien brouillon ne dépense rien : seule une histoire qui vient d’arriver se relit', async () => {
  ouvrir(App);
  records.set('statedraft:d1', { id: 'd1', phase: 'chat', transcript: 'x', turns: [{ who: 'claude', text: 'Ancienne' }] });
  await draft.open('d1');
  await laisser();
  expect(draft.d.phase).toBe('chat');
  expect(relues).toEqual([]);
});

test('personne n’a demandé cette relecture : elle ne bloque ni la validation ni une modification, qui la remplace', async () => {
  enAttente();
  ouvrir(App);
  await adapter();
  const cible = ouvrir(CreateView, { ondone: vi.fn() });
  await vi.waitFor(() => expect(draft.relectureSeule).toBe(true));
  await tick();
  expect(cible.querySelector('#writeFilm').disabled).toBe(false);
  expect(cible.querySelector('#relectureHistoire').textContent).toMatch(/relit ton histoire/);
  await draft.askChange('Change la fin');
  await laisser();
  expect(draft.relectureSeule).toBe(false);
  expect(draft.relecture).toBeUndefined();
  expect(issue.text).toBe('');
});

test('une relecture d’histoire en panne se dit et attend un clic', async () => {
  repondre = () => Promise.reject(new Error('Limite atteinte'));
  ouvrir(App);
  await adapter();
  await vi.waitFor(() => expect(issue.text).toMatch(/Relecture de l’histoire : .*Limite atteinte/));
  await laisser();
  expect(relues).toEqual(['histoire']);
});

/** Film ouvert dont les fichiers `cles` sont reçus. */
async function film(filtre) {
  await p.importText(fixture('conforme'));
  recevoir(p.jobs.filter((j) => j.kind === 'image' && filtre(j)));
  p.conn.gpt = p.conn.claude = 'ok';
}
// Dans l’app, l’adresse vient du contenu : elle reste la même en rouvrant le film. Chaque test a ses propres fichiers.
let essai = 0;
let histoires = 0;
const adresses = new WeakMap();
function recevoir(jobs, version = '') {
  for (const j of jobs) {
    const blob = new Blob([j.out]);
    adresses.set(blob, `/media/${essai}/${j.out}${version}`);
    records.set(`media${p.full(j.out)}`, blob);
    p.urls[j.out] = adresses.get(blob);
    p.ready[j.out] = true;
  }
}
const planche = (j) => j.group === 'char';
const cles = (filtre) => p.jobs.filter((j) => j.kind === 'image' && filtre(j)).map((j) => j.out);

test('les planches puis les images partent seules, par groupe complet, et jamais deux fois', async () => {
  ouvrir(App);
  await film(planche);
  await vi.waitFor(() => expect(relues.flat()).toEqual(cles(planche)));
  await vi.waitFor(() => expect(p.relectureImages).toBeUndefined());
  // Une image reçue sur trois : l’envoyer seule ferait une demande par image.
  relues.length = 0;
  const [premiere, ...reste] = p.jobs.filter((j) => j.kind === 'image' && !planche(j));
  recevoir([premiere]);
  await laisser();
  expect(relues).toEqual([]);
  recevoir(reste);
  await vi.waitFor(() => expect(relues.flat()).toEqual(cles((j) => !planche(j))));
  await vi.waitFor(() => expect(p.relectureImages).toBeUndefined());
  // Une image refaite est un nouveau fichier : elle seule repart.
  relues.length = 0;
  recevoir([premiere], '-2');
  await vi.waitFor(() => expect(relues).toEqual([[premiere.out]]));
});

test('après une panne ou un arrêt, les images attendent un clic, même en rouvrant le film', async () => {
  repondre = () => Promise.reject(new Error('Limite atteinte'));
  ouvrir(App);
  await film(planche);
  await vi.waitFor(() => expect(p.erreurRelecture?.texte).toContain('Limite atteinte'));
  await laisser();
  expect(relues).toHaveLength(1);
  await p.open(p.pkg.id);
  expect(p.imagesARelire('planches')).not.toEqual([]);
  await laisser();
  expect(relues).toHaveLength(1);
  enAttente();
  const clic = p.relireImages('planches');
  await vi.waitFor(() => expect(relues).toHaveLength(2));
  p.arreterRelecture();
  await clic;
  await laisser();
  expect(relues).toHaveLength(2);
});

test('une production qui coupe la relecture ne la refuse pas : elle repart ensuite', async () => {
  enAttente();
  ouvrir(App);
  await film(planche);
  await vi.waitFor(() => expect(relues).toHaveLength(1));
  p.arreterRelecture(true);
  await vi.waitFor(() => expect(relues).toHaveLength(2));
});

test('rien ne part sans compte relié, pendant une production, après « Arrêter » ou une fois les images validées', async () => {
  ouvrir(App);
  await film(() => false);
  p.conn.gpt = p.conn.claude = 'bad';
  recevoir(p.jobs.filter((j) => j.kind === 'image'));
  await laisser();
  p.running = true;
  p.conn.gpt = p.conn.claude = 'ok';
  await laisser();
  await p.noterAvis(avisArret.cle, avisArret.note(true)).catch(() => {});
  p.state.avis = { [avisArret.cle]: avisArret.note(true) };
  p.running = false;
  await laisser();
  p.state.imagesApproved = true;
  p.state.avis = {};
  await laisser();
  expect(relues).toEqual([]);
  p.state.imagesApproved = false;
  await vi.waitFor(() => expect(relues).not.toEqual([]));
});

test('lancer les images pendant la relecture des planches ne perd pas l’avis déjà payé', async () => {
  const finir = enAttente();
  ouvrir(App);
  await film(planche);
  await vi.waitFor(() => expect(relues).toHaveLength(1));
  p.running = true;
  finir();
  await laisser();
  const job = p.jobs.find(planche);
  expect(p.avisDe(job)).toBeUndefined();
  p.running = false;
  await vi.waitFor(() => expect(p.avisDe(job)?.verdict).toBe('garder'));
  expect(p.erreurRelecture).toBeUndefined();
});

// Le créateur regarde ses images avant de demander la miniature : l’avis doit déjà être là, puis suivre l’affiche.
test('les images des scènes se relisent avant la miniature, qui part ensuite seule', async () => {
  ouvrir(App);
  await film((j) => j.kind === 'image' && j.group !== 'mini');
  await vi.waitFor(() => expect(p.avisDe(p.producer('scene:1'))?.verdict).toBe('garder'));
  const avant = relues.length;
  recevoir([p.producer('mini')]);
  await vi.waitFor(() => expect(p.avisDe(p.producer('mini'))?.verdict).toBe('garder'));
  expect(relues).toHaveLength(avant + 1);
});
