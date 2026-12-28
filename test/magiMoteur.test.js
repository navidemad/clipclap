import { createHash } from 'node:crypto';
import { beforeEach, expect, test, vi } from 'vitest';
import { validateMedia } from '../src/lib/media';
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
vi.mock('../src/lib/magiMedia', () => ({ magi: vi.fn(), seedance: vi.fn() }));
vi.mock('../src/lib/frames', () => ({ continuityFrame: vi.fn(async () => 'data:image/jpeg;base64,cmFjY29yZA==') }));
vi.mock('../src/lib/media', () => ({ validateMedia: vi.fn(async () => 6), mediaResponse: vi.fn(async () => new Blob(['grok'])) }));

import { codex, grok } from '../src/lib/acpMedia';
import { unpackFilm } from '../src/lib/backup';
import { continuityFrame } from '../src/lib/frames';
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
  codex.mockReset();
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
  expect(p.blockedJob(p.producer('video:2'))).toMatch(/écris sa consigne/);
});

test('une scène déjà tournée renvoie à son propre prompt, que le bouton du haut ne prépare pas', () => {
  // « Prépare la vidéo avec le bouton en haut » lançait les autres scènes, payantes, au lieu de celle qu’on corrige.
  const j = p.producer('video:2');
  p.ready[j.out] = true;
  p.state.magi[2].source = 'texte d’avant la correction';
  expect(p.promptsManquants).not.toContain(2);
  expect(p.blockedJob(j)).toMatch(/« Consigne vidéo ».*« Réécrire ».*« Refaire »/);
  expect(p.blockedJob(j)).not.toMatch(/en haut/);
  // Une vidéo venue de Grok n’a pas encore de prompt : le bouton de sa fiche porte un autre nom.
  delete p.state.magi[2];
  expect(p.blockedJob(j)).toMatch(/« Écrire la consigne »/);
  delete p.ready[j.out];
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
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (15 min)', code: 'delai' });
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
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (15 min)', code: 'delai' });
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

const prixWan = { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48 } };
const origine = (n) => p.origine(p.producer(`video:${n}`));
async function copieDuFilm() {
  const write = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.backup();
    return await unpackFilm(write.mock.calls[0][1]);
  } finally {
    write.mockRestore();
  }
}

test('un film sauvegardé puis restauré garde ses prompts, ses corrections et l’origine des vidéos', async () => {
  // Trois dates différentes : un prompt restauré sans elles serait jugé périmé, puis réécrit par le prochain lot.
  p.state.jobs['img:2'].at = 2;
  await p.runOne('vid:1', prixWan);
  await p.replaceMedia('video:3', new Blob(['tournée']));
  const id = p.pkg.id;
  const { html, files } = await copieDuFilm();
  await p.importText(html, 'sauvegarde', undefined, files);
  expect(p.pkg.id).not.toBe(id);
  expect(p.state.magi[1]).toMatchObject({ texte: 'Prompt 1 @Image1', modifie: true });
  expect(p.magiAJour(1)).toBe(true);
  // L'image de la scène 2 a changé après l'écriture : le texte revient, mais ne peut pas partir au paiement.
  expect(p.state.magi[2].texte).toBe('Prompt 2 @Image1');
  expect(p.magiAJour(2)).toBe(false);
  expect(p.promptsManquants).toEqual([2]);
  expect(origine(1)).toBe('Happy Wan');
  // Une vidéo ajoutée par le créateur ne vient d'aucun service.
  expect(origine(3)).toBe('');
  expect(p.st(p.producer('video:3')).manual).toBe(true);
});

test('la musique suggérée par le Radar suit le film dans son fichier .studio', async () => {
  // Elle vit dans la fiche du film, pas dans son état : la sauvegarde l’oubliait et la suggestion disparaissait.
  const musique = 'After Dark — Mr.Kitty';
  await p.importText(fixture('conforme'), 'claude', { id: 'brouillon', pistesRadar: { actions: [], musique } });
  expect(p.musiqueRadar).toBe(musique);
  const { html, files } = await copieDuFilm();
  // Le brouillon d’origine reste sur l’ancien ordinateur.
  expect(files).not.toHaveProperty('draftId');
  await p.importText(html, 'sauvegarde', undefined, files);
  expect(p.musiqueRadar).toBe(musique);
  expect(records.get('pkgs' + p.pkg.id).draftId).toBeUndefined();
});

test('une ancienne sauvegarde se restaure sans inventer l’origine de ses vidéos', async () => {
  const { html, files } = await copieDuFilm();
  files.set('video:1', new Blob(['clip'], { type: 'video/mp4' }));
  for (const champ of ['magi', 'moteurs', 'dates']) delete files[champ];
  await p.importText(html, 'sauvegarde', undefined, files);
  expect(p.ready['video:1']).toBe(true);
  expect(p.state.magi).toBeUndefined();
  expect(origine(1)).toBe('');
});

test('reprendre une prise lui rend son service, même après une relance échouée et une sauvegarde', async () => {
  await p.runOne('vid:1', prixWan);
  // La relance efface la tâche précédente : l'origine de la vidéo gardée ne doit pas partir avec elle.
  magi.mockResolvedValueOnce({ ok: false, submitted: false, error: 'Refusé' });
  await p.runOne('vid:1', prixWan);
  expect(origine(1)).toBe('Happy Wan');
  settings.moteurVideo = 'grok';
  grok.mockResolvedValue({ ok: true, results: [{ url: 'data:video/mp4;base64,' }] });
  await p.runOne('vid:1');
  expect(origine(1)).toBe('Grok');
  await p.replaceMedia('video:1', new Blob(['tournée']));
  expect(origine(1)).toBe('');
  const { html, files } = await copieDuFilm();
  await p.importText(html, 'sauvegarde', undefined, files);
  const [parGrok, parWan] = p.takesFor('video:1');
  await p.chooseTake('video:1', parWan);
  expect(origine(1)).toBe('Happy Wan');
  expect(p.st(p.producer('video:1')).manual).toBe(false);
  await p.chooseTake('video:1', parGrok);
  expect(origine(1)).toBe('Grok');
  // La vidéo du créateur reste une vidéo du créateur quand il y revient.
  await p.chooseTake('video:1', p.takesFor('video:1').at(-1));
  expect(origine(1)).toBe('');
  expect(p.st(p.producer('video:1')).manual).toBe(true);
});

test('seule une vidéo née de la consigne en suit le découpage : ailleurs, une coupe reste à vérifier', async () => {
  // Un fichier importé ou une vidéo Grok n’a jamais reçu ces plans. Les excuser cacherait une coupe que personne n’a demandée.
  await p.modifierMagi(1, 'TIMELINE:\n[0-1.5s] Wide shot of @Image1.\n[1.5-4.4s] Close-up.\n[4.4-6s] Low angle.\nSOUND: wind.');
  await p.runOne('vid:1', prixWan);
  expect(p.coupesPrevues(1)).toEqual([1.5, 4.4]);
  await p.replaceMedia('video:1', new Blob(['tournée']));
  expect(p.coupesPrevues(1)).toEqual([]);
});

test('un film d’avant garde l’origine de ses vidéos à l’ouverture', async () => {
  const etat = records.get(`state${p.pkg.id}`);
  etat.jobs = {
    'vid:1': { st: 'done', manual: false, moteur: 'wan' },
    'vid:2': { st: 'done', manual: false },
    'vid:3': { st: 'done', manual: true },
  };
  for (const n of [1, 2, 3]) records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: 'video/mp4' }));
  await p.open(p.pkg.id);
  expect([1, 2, 3].map(origine)).toEqual(['Happy Wan', 'Grok', '']);
});

test('changer l’image d’une vidéo encore attendue ne fait pas oublier une demande peut-être payée', async () => {
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (15 min)', code: 'delai' });
  await p.runOne('vid:1', { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48 } });
  const { id } = p.state.jobs['vid:1'].request;
  expect(await p.replaceMedia('scene:1', new Blob(['autre'], { type: 'image/png' }))).toBeUndefined();
  expect(p.state.jobs['vid:1']).toMatchObject({ pendingResult: true, request: { id } });
  // Abandonner reste possible : le remplacement passe ensuite.
  await p.keepPrevious('vid:1');
  expect(await p.replaceMedia('scene:1', new Blob(['autre'], { type: 'image/png' }))).toBe(true);
});

test('une panne de connexion Grok n’accuse pas la clé Higgsfield après le changement de moteur', async () => {
  const cle = `state${p.pkg.id}`;
  const panne = { st: 'err', err: 'Connexion requise', code: 'connexion', accountFailureAt: 1 };
  records.set(cle, { ...records.get(cle), jobs: { 'vid:1': panne } });
  p.conn.wan = p.conn.grok = 'unknown';
  await p.open(p.pkg.id);
  expect(p.conn).toMatchObject({ wan: 'unknown', grok: 'bad' });
});

test('un « Refaire » refusé garde l’image, sa date, et les prompts Higgsfield écrits d’après elle', async () => {
  codex.mockResolvedValueOnce({ ok: false, submitted: false, error: 'Quota atteint', code: 'quota' });
  expect(p.magiAJour(1)).toBe(true);
  await p.runOne('img:1');
  expect(codex).toHaveBeenCalledOnce();
  expect(p.state.jobs['img:1']).toMatchObject({ st: 'err', code: 'quota' });
  // Périmés à tort, ils devaient être réécrits, donc consommer l’abonnement.
  expect(p.magiAJour(1)).toBe(true);
  await p.open(p.pkg.id);
  expect(p.magiAJour(1)).toBe(true);
});

test('abandonner un « Refaire » ne donne pas à Grok une vidéo ajoutée à la main', async () => {
  await p.replaceMedia('video:1', new Blob(['tournée']));
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (15 min)', code: 'delai' });
  await p.runOne('vid:1', { moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.48 } });
  await p.open(p.pkg.id);
  await p.keepPrevious('vid:1');
  await p.open(p.pkg.id);
  expect(p.state.jobs['vid:1'].manual).toBe(true);
  expect(p.origine(p.producer('video:1'))).toBe('');
});

const prixDuo = { moteur: 'wan', definition: '720p', simultanees: 2, usd: { 'vid:1': 0.48, 'vid:2': 0.48, 'vid:3': 0.8 } };
const prixTrio = { ...prixDuo, simultanees: 3 };
function retenirVideos() {
  const attentes = new Map();
  magi.mockImplementation((c, signal, phase) => {
    const { promise, resolve } = Promise.withResolvers();
    attentes.set(c.prompt, { resolve, signal, id: c.requestId });
    phase('sent');
    return promise;
  });
  return attentes;
}

test('deux vidéos indépendantes avancent ensemble, le raccord attend la prise enregistrée et chaque prix suit sa scène', async () => {
  // 2 dépend de 1. Seule 3 peut partir avant la fin de 1.
  p.pkg.scenes[2].cont = 'NOUVEAU DÉCOR';
  await p.modifierMagi(3, 'Prompt 3 @Image1');
  const encours = retenirVideos();
  const lot = p.runStep(3, prixDuo);
  await vi.waitFor(() => expect(encours.size).toBe(2));
  expect([...encours.keys()]).toEqual(['Prompt 1 @Image1', 'Prompt 3 @Image1']);
  expect(Object.values(p.progress).map((s) => s.id)).toEqual(['vid:1', 'vid:3']);
  encours.get('Prompt 3 @Image1').resolve({ ...video, usd: 0.76 });
  await vi.waitFor(() => expect(p.ready['video:3']).toBe(true));
  expect(encours.size).toBe(2);
  encours.get('Prompt 1 @Image1').resolve(video);
  await vi.waitFor(() => expect(encours.size).toBe(3));
  expect(magi.mock.calls[2][0].files.at(-1).data).toBe('data:image/jpeg;base64,cmFjY29yZA==');
  encours.get('Prompt 2 @Image1').resolve(video);
  await lot;
  const saved = records.get('state' + p.pkg.id);
  expect(saved.bilan.demandes.map((d) => [d.sortie, d.usd])).toEqual([
    ['video:1', 0.48],
    ['video:3', 0.76],
    ['video:2', 0.48],
  ]);
  for (const id of Object.keys(prixDuo.usd)) expect(saved.jobs[id].st).toBe('done');
  expect(p.progress).toEqual({});
});

async function troisIndependantes() {
  for (const n of [2, 3]) {
    p.pkg.scenes[n - 1].cont = 'NOUVEAU DÉCOR';
    await p.modifierMagi(n, `Prompt ${n} @Image1`);
  }
}

test('le choix au paiement dépend des raccords du lot et disparaît pour MAGI-2', async () => {
  const lot = p.jobs.filter((j) => j.kind === 'video');
  expect(p.maxVideos('wan', lot)).toBe(2); // 2 et 3 attendent la même scène 1.
  p.pkg.scenes[2].cont = 'MÊME DÉCOR QUE SCÈNE 2';
  expect(p.maxVideos('wan', lot)).toBe(1);
  await troisIndependantes();
  expect(p.maxVideos('wan', lot)).toBe(3);
  expect(p.maxVideos('magi', lot)).toBe(1);
});

async function independantes(nombre) {
  await troisIndependantes();
  for (let n = 4; n <= nombre; n++) {
    p.pkg.scenes.push({ ...p.pkg.scenes[2], n });
    p.jobs.push({ ...p.producer('video:3'), id: `vid:${n}`, n, out: `video:${n}`, refs: [`scene:${n}`] });
    records.set('media' + p.full(`scene:${n}`), new Blob([`image ${n}`], { type: 'image/png' }));
    p.ready[`scene:${n}`] = true;
    await p.modifierMagi(n, `Prompt ${n} @Image1`);
  }
}

test('la quatrième vidéo indépendante attend une place puis démarre sans attendre les deux autres', async () => {
  await independantes(4);
  const attentes = retenirVideos();
  const lot = p.runStep(3, { ...prixTrio, usd: { ...prixTrio.usd, 'vid:4': 0.8 } });
  await vi.waitFor(() => expect(attentes.size).toBe(3));
  expect([...attentes.keys()]).toEqual(['Prompt 3 @Image1', 'Prompt 4 @Image1', 'Prompt 1 @Image1']);
  attentes.get('Prompt 1 @Image1').resolve(video);
  await vi.waitFor(() => expect(attentes.size).toBe(4));
  expect(
    Object.values(p.progress)
      .map((s) => s.id)
      .sort(),
  ).toEqual(['vid:2', 'vid:3', 'vid:4']);
  for (const n of [2, 3, 4]) attentes.get(`Prompt ${n} @Image1`).resolve(video);
  await lot;
  expect(p.stepDone(3)).toBe(true);
});

test('à quatre, seule une scène au prix minimum du lot peut partir en plus, sans dépasser la prochaine scène prête', async () => {
  await independantes(7);
  const attentes = retenirVideos();
  // 3 à 7 ont la même durée. Le devis fait foi, même quand les scènes les moins chères ont fini.
  const usd = { ...prixTrio.usd, 'vid:3': 0.3, 'vid:4': 0.8, 'vid:5': 0.8, 'vid:6': 0.8, 'vid:7': 0.3 };
  expect(
    p.maxVideos(
      'wan',
      p.jobs.filter((j) => j.kind === 'video'),
    ),
  ).toBe(4);
  const lot = p.runStep(3, { ...prixTrio, simultanees: 4, usd });
  const ordre = () => magi.mock.calls.map(([c]) => c.prompt);
  await vi.waitFor(() => expect(attentes.size).toBe(3));
  expect(ordre()).toEqual(['Prompt 3 @Image1', 'Prompt 4 @Image1', 'Prompt 5 @Image1']);
  attentes.get('Prompt 3 @Image1').resolve({ ...video, usd: 0.25 });
  await vi.waitFor(() => expect(attentes.size).toBe(5));
  expect(ordre().slice(3)).toEqual(['Prompt 6 @Image1', 'Prompt 7 @Image1']);
  expect(magi.mock.calls[4][0].prix).toBe(0.3);
  attentes.get('Prompt 7 @Image1').resolve({ ...video, usd: 0.3 });
  await vi.waitFor(() => expect(p.ready['video:7']).toBe(true));
  expect(attentes.size).toBe(5);
  attentes.get('Prompt 4 @Image1').resolve(video);
  await vi.waitFor(() => expect(attentes.size).toBe(6));
  expect(ordre().at(-1)).toBe('Prompt 1 @Image1');
  for (const n of [5, 6, 1]) attentes.get(`Prompt ${n} @Image1`).resolve(video);
  await vi.waitFor(() => expect(attentes.size).toBe(7));
  attentes.get('Prompt 2 @Image1').resolve(video);
  await lot;
  expect(p.stepDone(3)).toBe(true);
});

test('un devis à quatre ne survit ni à un changement de lot ni à un raccord devenu obligatoire', async () => {
  await independantes(4);
  const prix = { ...prixTrio, simultanees: 4, usd: { ...prixTrio.usd, 'vid:4': 0.8 } };
  await p.runStep(3, { ...prix, usd: { ...prix.usd, 'vid:5': 0.2 } });
  expect(magi).not.toHaveBeenCalled();
  p.pkg.scenes[1].cont = 'MÊME DÉCOR QUE SCÈNE 1';
  await p.modifierMagi(2, 'Prompt 2 @Image1');
  expect(
    p.maxVideos(
      'wan',
      p.jobs.filter((j) => j.kind === 'video'),
    ),
  ).toBe(3);
  await p.runStep(3, prix);
  expect(magi).not.toHaveBeenCalled();
});

test('la quatrième vidéo incertaine suspend les suivantes et conserve les trois autres résultats sans nouvel achat', async () => {
  await independantes(5);
  const attentes = retenirVideos();
  const lot = p.runStep(3, { ...prixTrio, simultanees: 4, usd: { ...prixTrio.usd, 'vid:4': 0.8, 'vid:5': 0.8 } });
  await vi.waitFor(() => expect(attentes.size).toBe(4));
  const incertaine = attentes.get('Prompt 1 @Image1');
  incertaine.resolve({ ok: false, submitted: true, error: 'Réponse perdue' });
  await vi.waitFor(() => expect(p.state.jobs['vid:1'].pendingResult).toBe(true));
  for (const n of [5, 3, 4]) attentes.get(`Prompt ${n} @Image1`).resolve(video);
  await lot;
  expect(magi).toHaveBeenCalledTimes(4);
  expect(p.ready).toMatchObject({ 'video:3': true, 'video:4': true, 'video:5': true });
  expect(records.get('state' + p.pkg.id).jobs['vid:1'].request.id).toBe(incertaine.id);
});

test('un raccord illisible arrête le lot avant de payer une vidéo avec la mauvaise référence', async () => {
  continuityFrame.mockResolvedValueOnce(undefined);
  await p.runStep(3, prixTrio);
  expect(magi).toHaveBeenCalledTimes(1);
  expect(p.ready['video:1']).toBe(true);
  expect(p.state.bilan.demandes).toHaveLength(1);
});

test('trois suivis distincts gardent les bons prix même si la deuxième vidéo est refusée avant les autres', async () => {
  await troisIndependantes();
  const attentes = retenirVideos();
  const lot = p.runStep(3, prixTrio);
  await vi.waitFor(() => expect(attentes.size).toBe(3));
  const [trois, un, deux] = attentes.values();
  const suivi = () =>
    Object.values(p.progress)
      .map((s) => s.id)
      .sort();
  expect(suivi()).toEqual(['vid:1', 'vid:2', 'vid:3']);
  const etat = records.get('state' + p.pkg.id);
  expect([1, 2, 3].map((n) => etat.jobs[`vid:${n}`].request.id)).toEqual([un.id, deux.id, trois.id]);
  expect(new Set([un.id, deux.id, trois.id]).size).toBe(3);
  deux.resolve({ ok: false, submitted: false, error: 'Refus' });
  await vi.waitFor(() => expect(suivi()).toEqual(['vid:1', 'vid:3']));
  trois.resolve({ ...video, usd: 0.72 });
  un.resolve({ ...video, usd: 0.42 });
  await lot;
  const final = records.get('state' + p.pkg.id);
  expect(final.bilan.demandes.map((d) => [d.sortie, d.usd])).toEqual([
    ['video:3', 0.72],
    ['video:1', 0.42],
  ]);
  expect(final.jobs).toMatchObject({ 'vid:1': { st: 'done' }, 'vid:2': { st: 'err' }, 'vid:3': { st: 'done' } });
  expect(p.progress).toEqual({});
});

test('MAGI-2 reste en série même si le réglage courant est Happy Wan et que le lot indique trois vidéos', async () => {
  await troisIndependantes();
  const attentes = retenirVideos();
  const lot = p.runStep(3, { ...prixTrio, moteur: 'magi' });
  for (const n of [1, 2, 3]) {
    await vi.waitFor(() => expect(attentes.has(`Prompt ${n} @Image1`)).toBe(true));
    expect(attentes.size).toBe(n);
    expect(magi.mock.calls[n - 1][0].modele).toBe('magi');
    attentes.get(`Prompt ${n} @Image1`).resolve(video);
  }
  await lot;
  expect(p.state.bilan.demandes.every((d) => !d.tempsWan)).toBe(true);
  expect(p.stepDone(3)).toBe(true);
});

test('un prix absent bloque tout le lot, même si les premières scènes ont un prix', async () => {
  await troisIndependantes();
  await p.runStep(3, { ...prixDuo, usd: { 'vid:1': 0.48, 'vid:2': 0.48 } });
  expect(magi).not.toHaveBeenCalled();
  expect(p.operationError).toContain('prix');
});

test('un envoi incertain ne libère jamais de place pour la prochaine dépense', async () => {
  await troisIndependantes();
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Réponse perdue' });
  await p.runStep(3, prixDuo);
  expect(magi).toHaveBeenCalledTimes(1);
  expect(p.state.jobs['vid:3'].pendingResult).toBe(true);
});

test('un refus ne retire que sa facture et laisse l’autre vidéo déjà acceptée se terminer', async () => {
  await troisIndependantes();
  const attentes = retenirVideos();
  const lot = p.runStep(3, prixDuo);
  await vi.waitFor(() => expect(attentes.size).toBe(2));
  const [trois, un] = attentes.values();
  trois.resolve({ ok: false, submitted: false, error: 'Refus' });
  await vi.waitFor(() => expect(p.state.jobs['vid:3'].st).toBe('err'));
  expect(un.signal.aborted).toBe(false);
  un.resolve({ ...video, usd: 0.41 });
  await lot;
  expect(magi).toHaveBeenCalledTimes(2);
  expect(p.ready['video:1']).toBe(true);
  expect(p.state.bilan.demandes).toMatchObject([{ sortie: 'video:1', usd: 0.41 }]);
});

test('la pause garde les deux résultats, même simultanés, et ne paie pas une troisième vidéo', async () => {
  await troisIndependantes();
  const attentes = retenirVideos();
  const lot = p.runStep(3, prixDuo);
  await vi.waitFor(() => expect(attentes.size).toBe(2));
  p.pauseAfter();
  for (const { resolve } of attentes.values()) resolve(video);
  await lot;
  expect(magi).toHaveBeenCalledTimes(2);
  expect(p.ready).toMatchObject({ 'video:3': true, 'video:1': true });
  expect(records.get('state' + p.pkg.id).jobs).toMatchObject({ 'vid:3': { st: 'done' }, 'vid:1': { st: 'done' } });
});

test('arrêter trois vidéos puis rouvrir permet de récupérer chaque identifiant sans payer de nouveau', async () => {
  await troisIndependantes();
  const attentes = retenirVideos();
  const lot = p.runStep(3, prixTrio);
  await vi.waitFor(() => expect(attentes.size).toBe(3));
  await p.stopAll();
  for (const { signal, resolve } of attentes.values()) {
    expect(signal.aborted).toBe(true);
    resolve({ ok: false, submitted: true, error: 'Arrêté' });
  }
  await lot;
  await p.open(p.pkg.id);
  magi.mockResolvedValue(video);
  for (const n of [1, 2, 3]) {
    const id = 'vid:' + n;
    expect(p.state.jobs[id].pendingResult).toBe(true);
    await p.collectOne(id);
    expect(magi.mock.calls.at(-1)[0]).toEqual({ cmd: 'collect', requestId: attentes.get(`Prompt ${n} @Image1`).id });
  }
  expect(p.state.bilan.demandes).toHaveLength(3);
  expect(magi.mock.calls.map(([c]) => c.cmd)).toEqual(['run', 'run', 'run', 'collect', 'collect', 'collect']);
});

test('un échec pendant le dépôt des images de la seconde vidéo interrompt ce dépôt avant le paiement', async () => {
  await troisIndependantes();
  const premiere = Promise.withResolvers();
  magi
    .mockImplementationOnce((_c, _signal, phase) => {
      phase('sent');
      return premiere.promise;
    })
    .mockImplementationOnce(
      (_c, signal) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => resolve({ ok: false, submitted: false, error: 'Arrêté' }));
        }),
    );
  const lot = p.runStep(3, prixDuo);
  await vi.waitFor(() => expect(magi).toHaveBeenCalledTimes(2));
  premiere.resolve({ ok: false, submitted: true, error: 'Suivi interrompu' });
  await lot;
  expect(magi.mock.calls[1][1].aborted).toBe(true);
  expect(p.state.bilan.demandes).toMatchObject([{ sortie: 'video:3' }]);
  expect(p.state.jobs['vid:3'].pendingResult).toBe(true);
  expect(magi).toHaveBeenCalledTimes(2);
});

test('le coût réel remplace le prix accepté dans le film enregistré, sans toucher à un bilan qui a changé entre-temps', async () => {
  const couts = vi.fn(async () => [0.27, null]);
  vi.stubGlobal('window', Object.assign(window, { studio: { higgsfield: { couts } } }));
  try {
    const demandes = () => [
      { sortie: 'scene:1', reprise: false, ms: 1 },
      { sortie: 'video:1', reprise: false, ms: 1, moteur: 'wan', usd: 0.6, id: 'a' },
      { sortie: 'video:2', reprise: false, ms: 1, moteur: 'wan', usd: 1, id: 'b' },
    ];
    p.state.bilan = { demandes: demandes() };
    await p.releverCouts();
    expect(couts.mock.calls[0]).toEqual([
      p.pkg.id,
      [
        { id: 'a', sortie: 'video:1', moteur: 'wan', usd: 0.6 },
        { id: 'b', sortie: 'video:2', moteur: 'wan', usd: 1 },
      ],
    ]);
    expect(records.get(`state${p.pkg.id}`).bilan.demandes.map((d) => d.reel)).toEqual([undefined, 0.27, undefined]);
    expect(p.occupied).toBe(false);
    // Une vidéo a échoué pendant la lecture : écrire l'ancienne réponse poserait un coût sur la mauvaise ligne.
    p.state.bilan = { demandes: demandes() };
    couts.mockImplementationOnce(async () => {
      p.state.bilan.demandes.splice(1, 1);
      return [0.27, 0.45];
    });
    await p.releverCouts();
    expect(p.state.bilan.demandes.some((d) => 'reel' in d)).toBe(false);
  } finally {
    delete window.studio;
  }
});

test('Happy Wan à deux places commence par le raccord qui débloque la fin du film, même si le réglage a changé', async () => {
  // 1 est indépendante. 2 → 3 dure 16 s. La vidéo 3 doit attendre le vrai raccord de 2.
  p.pkg.scenes[1].cont = 'NOUVEAU DÉCOR';
  p.pkg.scenes[2].cont = 'MÊME DÉCOR QUE SCÈNE 2';
  for (const n of [2, 3]) await p.modifierMagi(n, `Prompt ${n} @Image1`);
  settings.moteurVideo = 'magi';
  await p.runStep(3, prixDuo);
  expect(magi.mock.calls.map(([c]) => [c.prompt, c.duration, c.prix])).toEqual([
    ['Prompt 2 @Image1', 6, 0.48],
    ['Prompt 1 @Image1', 6, 0.48],
    ['Prompt 3 @Image1', 10, 0.8],
  ]);
  expect(magi.mock.calls[2][0].files.at(-1).data).toBe('data:image/jpeg;base64,cmFjY29yZA==');
});

test('après des retours dans le désordre, chaque vidéo garde ses propres durées sans les transmettre au calcul du prix', async () => {
  await troisIndependantes();
  const attentes = retenirVideos();
  const lot = p.runStep(3, prixTrio);
  await vi.waitFor(() => expect(attentes.size).toBe(3));
  for (const n of [2, 1, 3]) {
    attentes.get(`Prompt ${n} @Image1`).resolve({ ...video, acceptationMs: n * 100, suiviWan: { lectures: n, finObserveeMs: n * 5000 } });
    await vi.waitFor(() => expect(p.ready[`video:${n}`]).toBe(true));
  }
  await lot;
  await p.open(p.pkg.id);
  const { coutsAChercher, lireBilan } = await import('../src/lib/bilan');
  const bilan = p.state.bilan;
  for (const n of [1, 2, 3]) {
    const id = attentes.get(`Prompt ${n} @Image1`).id;
    expect(bilan.demandes.find((d) => d.id === id)).toMatchObject({
      sortie: `video:${n}`,
      tempsWan: {
        preparationMs: expect.any(Number),
        acceptationMs: n * 100,
        suivi: { lectures: n, finObserveeMs: n * 5000 },
        enregistrementMs: expect.any(Number),
        totalMs: expect.any(Number),
      },
    });
  }
  expect(JSON.stringify(coutsAChercher(bilan))).not.toContain('tempsWan');
  expect(JSON.stringify(lireBilan(bilan))).not.toContain('tempsWan');
});

test('récupérer une vidéo complète les mesures de sa tentative sans changer son délai initial ni repayer', async () => {
  magi.mockResolvedValueOnce({
    ok: false,
    submitted: true,
    error: 'Attente',
    code: 'delai',
    acceptationMs: 19,
    suiviWan: { lectures: 2, fileObserveeMs: 3 },
  });
  await p.runOne('vid:1', prixWan);
  const avant = structuredClone(records.get('state' + p.pkg.id).bilan.demandes[0]);
  await p.open(p.pkg.id);
  magi.mockResolvedValueOnce({ ...video, suiviWan: { lectures: 1, finObserveeMs: 25, telechargementMs: 40 } });
  await p.collectOne('vid:1');
  const bilan = records.get('state' + p.pkg.id).bilan.demandes;
  expect(bilan).toHaveLength(1);
  expect(bilan[0]).toMatchObject({
    id: avant.id,
    ms: avant.ms,
    tempsWan: {
      acceptationMs: 19,
      suivi: { lectures: 2, fileObserveeMs: 3 },
      recuperation: { lectures: 1, finObserveeMs: 25, telechargementMs: 40 },
      enregistrementMs: expect.any(Number),
    },
  });
  expect(bilan[0].tempsWan.totalMs).toBeUndefined();
  expect(magi.mock.calls.map(([c]) => c.cmd)).toEqual(['run', 'collect']);
});

test('le temps total comprend la copie locale sans la facturer au temps de réponse de Happy Wan', async () => {
  let ms = 100;
  const horloge = vi.spyOn(performance, 'now').mockImplementation(() => ms);
  try {
    magi.mockImplementationOnce(async () => {
      ms += 5200;
      return video;
    });
    p.saveFile = async () => {
      ms += 225;
    };
    await p.runOne('vid:1', prixWan);
    expect(records.get('state' + p.pkg.id).bilan.demandes[0]).toMatchObject({
      ms: 5200,
      tempsWan: { preparationMs: 0, enregistrementMs: 225, totalMs: 5425 },
    });
  } finally {
    horloge.mockRestore();
  }
});

test('la perte du chronométrage final ne remet jamais la prise payée en attente', async () => {
  const enregistrer = p.saveState.bind(p);
  let refuse = false;
  const spy = vi.spyOn(p, 'saveState').mockImplementation(() => {
    if (p.state.bilan?.demandes.at(-1)?.tempsWan?.totalMs != null) {
      refuse = true;
      throw new Error('Disque plein');
    }
    return enregistrer();
  });
  try {
    await p.runOne('vid:1', prixWan);
    expect(refuse).toBe(true);
    expect(p.state.jobs['vid:1'].st).toBe('done');
    await p.open(p.pkg.id);
    expect(p.state.jobs['vid:1'].st).toBe('done');
    expect(p.ready['video:1']).toBe(true);
    expect(magi).toHaveBeenCalledTimes(1);
    expect(p.state.bilan.demandes).toHaveLength(1);
  } finally {
    spy.mockRestore();
  }
});

const empreinte = (message) => createHash('sha256').update(JSON.stringify(message)).digest('hex');
async function interrompreVideo(moteur = 'wan') {
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai' });
  await p.runOne('vid:1', { ...prixWan, moteur });
  const { requestId: id, modele, definition, prompt, duration: duree, files, prix } = magi.mock.calls[0][0];
  const revision = 'magi:' + empreinte({ id, modele, definition, prompt, duree, images: files.map((f) => f.data), prix });
  return { projet: p.pkg.id, tache: 'vid:1', id, revision };
}

test.each(['wan', 'magi'])(
  'la reprise automatique %s ne repaie pas, ne remplace aucun fichier externe et ne repart pas après réception',
  async (moteur) => {
    const r = await interrompreVideo(moteur);
    settings.moteurVideo = 'grok';
    p.saveFile = vi.fn();
    await p.collectOne(r.tache, r);
    await p.collectOne(r.tache, r);
    expect(magi.mock.calls.map(([c]) => c.cmd)).toEqual(['run', 'collect']);
    expect(magi.mock.calls[1][0].requestId).toBe(r.id);
    expect(p.ready['video:1']).toBe(true);
    expect(p.state.bilan.demandes).toMatchObject([{ id: r.id, usd: 0.48 }]);
    expect(p.saveFile).not.toHaveBeenCalled();
    expect(p.state.copyMissing).toBe(true);
  },
);

test('la reprise refuse les demandes périmées, les prises à remplacer et les validations retirées', async () => {
  const r = await interrompreVideo();
  for (const delta of [{ id: 'autre' }, { projet: 'autre' }, { revision: r.revision + '0' }])
    await p.collectOne(r.tache, { ...r, ...delta });
  p.state.imagesApproved = false;
  await p.collectOne(r.tache, r);
  p.state.imagesApproved = true;
  p.state.bilan.demandes[0].reprise = true;
  await p.collectOne(r.tache, r);
  p.state.bilan.demandes[0].reprise = false;
  records.set('media' + p.full('scene:1'), new Blob(['autre']));
  await p.collectOne(r.tache, r);
  expect(magi).toHaveBeenCalledTimes(1);
  expect(p.state.jobs[r.tache].pendingResult).toBe(true);
});

test('un fichier endommagé ou un suivi incertain laisse la récupération manuelle et le paiement intacts', async () => {
  const r = await interrompreVideo();
  const etat = JSON.parse(JSON.stringify(p.state.jobs[r.tache]));
  magi.mockResolvedValueOnce({ ok: false, submitted: true, error: 'En cours' });
  await p.collectOne(r.tache, r);
  expect(p.state.jobs[r.tache]).toEqual(etat);
  validateMedia.mockRejectedValueOnce(new Error('MP4 illisible'));
  await p.collectOne(r.tache, r);
  expect(magi).toHaveBeenCalledTimes(3);
  expect(p.state.jobs[r.tache]).toEqual(etat);
  expect(p.state.bilan.demandes[0].usd).toBe(0.48);
  expect(p.ready['video:1']).toBeFalsy();
});

test('Codex en duo retrouve la miniature sans approuver les images ni reprendre une ancienne illustration sans titre', async () => {
  delete p.state.imagesApproved;
  delete p.ready.mini;
  records.delete('media' + p.full('mini'));
  delete p.state.jobs.mini;
  codex.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai' }).mockResolvedValueOnce(video);
  await p.runOne('mini');
  const { requestId: id, prompt: text, files } = codex.mock.calls[0][0];
  const revision = 'acp:duo:' + empreinte({ agent: 'codex', id, text, images: files.map((f) => f.data) });
  const r = { projet: p.pkg.id, tache: 'mini', id, revision };
  p.state.jobs.mini.request.illustration = true;
  await p.collectOne('mini', r);
  expect(codex).toHaveBeenCalledTimes(1);
  delete p.state.jobs.mini.request.illustration;
  await p.collectOne('mini', r);
  expect(codex.mock.calls[1][0]).toEqual({ cmd: 'collect', requestId: id });
  expect(p.ready.mini).toBe(true);
  expect(p.state.imagesApproved).toBeFalsy();
});

test('une vidéo Grok garde sa durée et son fournisseur après une interruption', async () => {
  settings.moteurVideo = 'grok';
  grok.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai' }).mockResolvedValueOnce(video);
  await p.runOne('vid:1');
  const { requestId: id, prompt: text, files, duration } = grok.mock.calls[0][0];
  const message = { agent: 'grok', id, duration, text, images: files.map((f) => f.data) };
  const r = { projet: p.pkg.id, tache: 'vid:1', id, revision: 'acp:' + empreinte(message) };
  settings.moteurVideo = 'magi';
  await p.collectOne(r.tache, { ...r, revision: 'acp:' + empreinte({ ...message, duration: duration + 1 }) });
  expect(grok).toHaveBeenCalledTimes(1);
  await p.collectOne(r.tache, r);
  expect(grok.mock.calls[1][0]).toEqual({ cmd: 'collect', requestId: id });
  expect(magi).not.toHaveBeenCalled();
});

test('la relecture gratuite contrôle les prises et le texte réellement enregistrés sans réécrire ni commander', async () => {
  const close = vi.fn();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 1065, height: 1477, close })),
  );
  try {
    const avant = JSON.stringify(p.state);
    const alertes = await p.verifierAvantPrix([p.producer('video:1')]);
    expect(alertes.join(' ')).toMatch(/rubrique/);
    expect(alertes.join(' ')).toMatch(/9:16/);
    expect(close).toHaveBeenCalled();
    expect(JSON.stringify(p.state)).toBe(avant);
    expect(magi).not.toHaveBeenCalled();
    expect(codex).not.toHaveBeenCalled();
    records.delete(`media${p.full('scene:1')}`);
    await expect(p.verifierAvantPrix([p.producer('video:1')])).rejects.toThrow(/Scène 1/);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('le raccord est attendu dans le lot, annoncé sur image fixe en solo et vérifié si la vidéo existe', async () => {
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 941, height: 1672, close: vi.fn() })),
  );
  try {
    const un = p.producer('video:1'),
      deux = p.producer('video:2');
    expect((await p.verifierAvantPrix([deux])).join(' ')).toContain('image de départ de la scène 1');
    expect((await p.verifierAvantPrix([un, deux])).join(' ')).not.toMatch(/raccord|9:16/);
    p.ready['video:1'] = true;
    records.set(`media${p.full('video:1')}`, new Blob(['prise']));
    continuityFrame.mockResolvedValueOnce(undefined);
    await expect(p.verifierAvantPrix([deux])).rejects.toThrow(/raccord.*scène 1/);
    expect(magi).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

async function retourAuGarage() {
  const repere = { nom: 'enseigne', debut: 'au-dessus de la porte', fin: 'au-dessus de la porte' };
  for (const i of [0, 2]) p.pkg.scenes[i].raccords = [{ ...repere }];
  const rang = p.referencesMagi(3).length;
  const texte = `@Image${rang} = previous state of the place, continuity only, never a shot to reproduce.`;
  await p.modifierMagi(3, texte);
  const lot = p.jobs.filter((j) => j.kind === 'video');
  const choix = await p.decorsDuLot(lot);
  expect(choix).toMatchObject([{ id: 'vid:3', parent: 1, repere: 'enseigne' }]);
  return { texte, prix: { ...prixDuo, decors: { 'vid:3': choix[0].accord } } };
}

test('la scène de retour peut partir pendant la première, la scène qui poursuit le geste attend toujours la vidéo', async () => {
  const { texte, prix } = await retourAuGarage();
  const attentes = retenirVideos();
  const lot = p.runStep(3, prix);
  await vi.waitFor(() => expect(attentes.size).toBe(2));
  expect(attentes.has('Prompt 1 @Image1')).toBe(true);
  expect(attentes.has(texte)).toBe(true);
  const image = magi.mock.calls.find(([c]) => c.prompt === texte)[0].files.at(-1);
  expect(image.data).toBe('data:image/png;base64,' + btoa('scene:1'));
  attentes.get(texte).resolve(video);
  await vi.waitFor(() => expect(p.ready['video:3']).toBe(true));
  expect(magi).toHaveBeenCalledTimes(2);
  attentes.get('Prompt 1 @Image1').resolve(video);
  await vi.waitFor(() => expect(attentes.size).toBe(3));
  expect(magi.mock.calls[2][0].files.at(-1).data).toBe('data:image/jpeg;base64,cmFjY29yZA==');
  attentes.get('Prompt 2 @Image1').resolve(video);
  await lot;
  expect(p.stepDone(3)).toBe(true);
});

test('un accord de décor ne se déplace pas et ne survit ni à une image remplacée ni à une retouche', async () => {
  const { prix } = await retourAuGarage();
  const accord = prix.decors['vid:3'];
  await p.runStep(3, { ...prix, decors: { 'vid:2': accord } });
  await p.runStep(3, { ...prix, moteur: 'magi' });
  const key = 'media' + p.full('scene:1');
  const original = records.get(key);
  records.set(key, new Blob(['remplacement'], { type: 'image/png' }));
  await p.runStep(3, prix);
  records.set(key, original);
  p.state.magi[3].texte += ' Nouveau geste';
  await p.runStep(3, prix);
  expect(magi).not.toHaveBeenCalled();
  expect(p.state.bilan?.demandes ?? []).toHaveLength(0);
});

test('la reprise de la scène sur image fixe garde les mêmes octets après arrivée de la vidéo, sans racheter', async () => {
  const { texte, prix } = await retourAuGarage();
  magi.mockImplementation(async (c) => (c.prompt === texte ? { ok: false, submitted: true, error: 'Délai' } : video));
  await p.runStep(3, prix);
  expect(p.ready['video:1']).toBe(true);
  const {
    requestId: id,
    modele,
    definition,
    prompt,
    duration: duree,
    files,
    prix: usd,
  } = magi.mock.calls.find(([c]) => c.prompt === texte)[0];
  expect(files.at(-1).data).toBe('data:image/png;base64,' + btoa('scene:1'));
  const revision = 'magi:' + empreinte({ id, modele, definition, prompt, duree, images: files.map((f) => f.data), prix: usd });
  const r = { projet: p.pkg.id, tache: 'vid:3', id, revision };
  expect(records.get('state' + p.pkg.id).jobs[r.tache].request.decor).toBe(prix.decors[r.tache]);
  magi.mockClear();
  await p.collectOne(r.tache, { ...r, revision: revision + '0' });
  expect(magi).not.toHaveBeenCalled();
  await p.collectOne(r.tache, r);
  expect(magi.mock.calls.map(([c]) => c)).toEqual([{ cmd: 'collect', requestId: id }]);
  expect(p.ready['video:3']).toBe(true);
});

test('sans accord, le retour pourtant éligible reçoit la vue de la vidéo', async () => {
  const { texte } = await retourAuGarage();
  await p.runStep(3, prixTrio);
  const recu = magi.mock.calls.find(([c]) => c.prompt === texte)[0];
  expect(recu.files.at(-1).data).toBe('data:image/jpeg;base64,cmFjY29yZA==');
});

test('même en série le choix du décor pour la troisième scène ne remplace jamais une vidéo illisible pour la deuxième', async () => {
  const { prix } = await retourAuGarage();
  continuityFrame.mockResolvedValueOnce(undefined);
  await p.runStep(3, { ...prix, simultanees: 1 });
  expect(magi.mock.calls.map(([c]) => c.prompt)).toEqual(['Prompt 1 @Image1']);
  expect(p.state.jobs['vid:2'].err).toContain('vidéo de raccord');
});
