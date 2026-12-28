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

// Une vidéo refusée ou décevante se corrige par une phrase. L’IA rend un texte complet, contrôlé comme à l’écriture.
test('l’IA modifie le prompt d’une scène à la demande, sans rien enregistrer avant l’accord', async () => {
  await p.modifierMagi(1, scene1);
  const job = p.producer('video:1');
  p.state.jobs['vid:1'] = { st: 'err', err: 'Contenu refusé.' };
  const nouveau = scene1.replace('Close-up', 'Wide shot');
  acp.mockResolvedValueOnce({ data: `CHANGEMENTS : Le plan est plus large.\n\n${nouveau}`, cut: false });
  const signal = new AbortController().signal;
  const proposition = await p.proposerRetouche(job, scene1, 'Un plan plus large', signal);
  expect(proposition).toMatchObject({ changements: 'Le plan est plus large.', texte: nouveau });
  const { text, images } = acp.mock.calls[0][1];
  expect(JSON.parse(text.slice(text.lastIndexOf('\n{') + 1))).toMatchObject({
    texte_actuel: scene1,
    demande: 'Un plan plus large',
    refus: 'Contenu refusé.',
  });
  expect(images).toHaveLength(2);
  expect(p.state.magi[1].texte).toBe(scene1);
  // Une retouche faite pendant l’écriture ne doit pas disparaître sous la proposition.
  await p.modifierMagi(1, scene1.replace('room', 'street'));
  expect(await p.garderRetouche(job, scene1, proposition)).toMatch(/changé/);
  expect(p.state.magi[1].texte).toContain('street');
  expect(await p.garderRetouche(job, p.state.magi[1].texte, proposition)).toBe('');
  // Le choix accepté est protégé : le lot ne le réécrira pas dans le dos du créateur.
  expect(p.state.magi[1]).toMatchObject({ texte: nouveau, modifie: true });
  expect(p.magiAJour(1)).toBe(true);
});

test('la vidéo reçue part avec la demande, et une proposition qui change une réplique ou ne change rien est refusée', async () => {
  await p.modifierMagi(1, scene1);
  recevoir(1, 'a');
  const job = p.producer('video:1');
  const demander = () => p.proposerRetouche(job, scene1, 'Il parle plus fort', new AbortController().signal);
  acp.mockResolvedValueOnce({ data: `CHANGEMENTS : Voix.\n\n${scene1.replace('Ma robe', 'Mon pull')}`, cut: false });
  await expect(demander()).rejects.toThrow(/répliques/);
  // Deux références, puis le début, le milieu et la fin de la vidéo à corriger.
  expect(acp.mock.calls[0][1].images).toHaveLength(5);
  acp.mockResolvedValueOnce({ data: `CHANGEMENTS : Rien.\n\n${scene1}\n`, cut: false });
  await expect(demander()).rejects.toThrow(/rien changé/);
  expect(p.state.magi[1].texte).toBe(scene1);
  // Une réplique déjà serrée se garde : tout refuser empêcherait de corriger autre chose. Une réplique devenue serrée est écartée.
  const serre = (texte) => texte.replace('[0-6s]', '[0-0.5s]').replace('\nSOUND', '\n[0.5-6s] Wide.\nSOUND');
  acp.mockResolvedValueOnce({ data: serre(scene1), cut: false });
  await expect(demander()).rejects.toThrow(/manque de temps/);
  acp.mockResolvedValueOnce({ data: serre(scene1).replace('room', 'street'), cut: false });
  const { texte } = await p.proposerRetouche(job, serre(scene1), 'Un bruit de rue', new AbortController().signal);
  expect(texte).toContain('street');
  // Même règle pour un film qui commence en silence : l’ancien texte se corrige, une retouche n’en ajoute pas un.
  const tardif = (texte) => texte.replace('[0-6s]', '[0-1s] Wide.\n[1-6s]');
  acp.mockResolvedValueOnce({ data: tardif(scene1), cut: false });
  await expect(demander()).rejects.toThrow(/commence par 1 s sans parole/);
  acp.mockResolvedValueOnce({ data: tardif(scene1).replace('room', 'street'), cut: false });
  await expect(p.proposerRetouche(job, tardif(scene1), 'Un bruit de rue', new AbortController().signal)).resolves.toBeTruthy();
});

vi.mock('../src/lib/media', () => ({
  mediaResponse: async () => new Blob(['image'], { type: 'image/png' }),
  validateMedia: async () => {},
}));

// Garder la scène 3 en vol, sans référence à une autre scène, permet de vérifier les chevauchements sans minuterie ni véritable liaison.
function lotImages({ writer = 'claude', moteur = 'wan', anticiper = true, limite = 2 } = {}) {
  settings.writer = writer;
  settings.moteurVideo = moteur;
  p.producer('scene:3').refs = ['char:MAELLE', 'char:INES'];
  for (const j of p.jobs.filter(p.steps[2].f)) {
    records.delete(`media${p.full(j.out)}`);
    p.ready[j.out] = false;
    delete p.state.jobs[j.id];
  }
  const images = [],
    prompts = [];
  acp.mockImplementation((agent, action, options) => {
    const image = agent === 'codex';
    const attente = Promise.withResolvers();
    (image ? images : prompts).push({ ...attente, agent, action, signal: options.signal });
    options.started?.(!image, image ? limite : undefined);
    return attente.promise;
  });
  const lot = p.runStep(2, undefined, true, anticiper);
  return { images, prompts, lot };
}
const png = { data: 'iVBORw0KGgo=', limiteImages: 2 };
async function envoi(file, i) {
  await vi.waitFor(() => expect(file.length).toBeGreaterThan(i));
  return file[i];
}

test('deux images et un seul Claude avancent ensemble, sans perdre les raccords, les dépenses ni la validation', async () => {
  const { images, prompts, lot } = lotImages();
  await envoi(images, 1);
  expect(prompts).toHaveLength(0);
  images[0].resolve(png);
  const premier = await envoi(prompts, 0);
  expect(premier.agent).toBe('claude-brouillon');
  expect(records.get(`state${p.pkg.id}`).brouillonEnAttente).toBe(1);
  (await envoi(images, 2)).resolve(png);
  await vi.waitFor(() => expect(p.ready['scene:2']).toBe(true));
  expect(prompts).toHaveLength(1);
  premier.resolve({ data: scene1, suiteBrouillons: true });
  const second = await envoi(prompts, 1);
  expect(second.action.text).toContain('"plans_precedents"');
  expect(second.action.images).toHaveLength(4);
  expect(second.action.images.at(-1)).toEqual(premier.action.images[0]);
  second.resolve({ data: scene2, suiteBrouillons: false });
  await vi.waitFor(() => expect(p.magiAJour(2)).toBe(true));
  images[1].resolve(png);
  await lot;
  expect(prompts).toHaveLength(2);
  await p.open(p.pkg.id);
  expect(p.state.brouillonEnAttente).toBeUndefined();
  expect(p.magiAJour(1) && p.magiAJour(2)).toBe(true);
  expect(p.promptsManquants).toEqual([3]);
  expect(p.state.bilan.demandes).toHaveLength(3);
  expect(p.blockedReason(3)).toMatch(/Valide/);
  expect(p.aConfirmer).toBeFalsy();
});

async function finirImages({ images, lot }, debut = 1) {
  for (let i = debut; i < 3; i++) (await envoi(images, i)).resolve(png);
  await lot;
}

test.each([{ writer: 'chatgpt' }, { moteur: 'grok' }, { anticiper: false }, { limite: 1 }])(
  'aucune rédaction sans double accord et deux places Codex (%j)',
  async (options) => {
    const essai = lotImages(options);
    await finirImages(essai, 0);
    expect(essai.prompts).toHaveLength(0);
  },
);

test('la baisse du quota Claude conserve la réponse reçue, mais ne lance pas la suivante', async () => {
  const essai = lotImages({ moteur: 'magi' });
  (await envoi(essai.images, 0)).resolve(png);
  const premier = await envoi(essai.prompts, 0);
  premier.resolve({ data: scene1 });
  await vi.waitFor(() => expect(p.magiAJour(1)).toBe(true));
  (await envoi(essai.images, 2)).resolve(png);
  await vi.waitFor(() => expect(p.ready['scene:2']).toBe(true));
  expect(essai.prompts).toHaveLength(1);
  await finirImages(essai);
});

test.each(['quota', 'incomplet', 'raccord', 'arrêt', 'pause', 'quota Codex', 'image refusée'])(
  'la rédaction s’arrête sans écraser les résultats déjà reçus (%s)',
  async (raison) => {
    const essai = lotImages();
    const { images, prompts, lot } = essai;
    (await envoi(images, 0)).resolve(png);
    const premier = await envoi(prompts, 0);
    await envoi(images, 2);
    if (raison === 'raccord') p.state.jobs['char:MAELLE'].at++;
    if (raison === 'arrêt') {
      await p.stopAll();
      expect(premier.signal.aborted).toBe(true);
    }
    if (raison === 'pause') p.pauseAfter();
    if (raison === 'quota Codex') {
      images[2].resolve({ ...png, limiteImages: 1 });
      await vi.waitFor(() => expect(p.ready['scene:2']).toBe(true));
    }
    if (raison === 'image refusée') {
      images[1].reject(new Error('refus'));
      await vi.waitFor(() => expect(p.st(p.producer('scene:3')).st).toBe('err'));
    }
    if (raison === 'quota') premier.reject(new Error('quota'));
    else premier.resolve({ data: scene1, cut: raison === 'incomplet', suiteBrouillons: true });
    if (['arrêt', 'pause', 'image refusée'].includes(raison)) {
      images[1].resolve(png);
      images[2].resolve(png);
      await lot;
      expect(images).toHaveLength(3);
    } else {
      await finirImages(essai);
      expect(p.stepDone(2)).toBe(true);
    }
    expect(prompts).toHaveLength(1);
    await p.open(p.pkg.id);
    expect(p.ready['scene:1']).toBe(true);
    if (['pause', 'quota Codex', 'image refusée'].includes(raison)) expect(p.magiAJour(1)).toBe(true);
    else {
      expect(p.state.magi?.[1]).toBeUndefined();
      expect(p.peutAnticiper).toBe(false);
      expect(p.state.brouillonEnAttente).toBe(1);
      await p.modifierMagi(1, 'Prompt relu');
      expect(p.state.brouillonEnAttente).toBeUndefined();
    }
  },
);

test('un texte retouché ne sera ni remplacé ni utilisé comme raccord après régénération de son image', async () => {
  await p.modifierMagi(1, 'Mon texte');
  const essai = lotImages();
  await finirImages(essai, 0);
  expect(essai.prompts).toHaveLength(0);
  expect(p.state.magi[1].texte).toBe('Mon texte');
  expect(p.magiAJour(1)).toBe(false);
});
