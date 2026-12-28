import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { files as prompts } from '../src/lib/settings.svelte';
import { fixture, read } from './load';

const records = new Map();
vi.mock('../src/lib/db', () => ({
  projectNameKey: (key) => `__name:${key}`,
  get: vi.fn(async (s, k) => records.get(s + k)),
  put: vi.fn(async (s, k, v) => records.set(s + k, v)),
  commit: vi.fn(async (writes, _mode, remove = []) => {
    for (const key of remove) records.delete(`media${key}`);
    for (const [s, k, v] of writes) records.set(s + k, v);
  }),
  keys: vi.fn(async () => []),
}));
vi.mock('../src/lib/tiktok', async (original) => ({ ...(await original()), readTikTok: vi.fn() }));

vi.mock('../src/lib/acpMedia', () => ({ codex: vi.fn(), grok: vi.fn() }));

import { codex } from '../src/lib/acpMedia';
import { readTikTok } from '../src/lib/tiktok';

vi.stubGlobal(
  '$state',
  Object.assign((v) => v, { snapshot: structuredClone }),
);
const { production: p } = await import('../src/lib/production.svelte');
const { draft } = await import('../src/lib/draft.svelte');
vi.stubGlobal('createImageBitmap', async () => ({ close() {} }));
// La police de l'app, copiée à côté des scripts de montage.
const reseau = globalThis.fetch;
vi.stubGlobal('fetch', (url, ...reste) =>
  String(url).startsWith('/polices/') ? Promise.resolve(new Response('police')) : reseau(url, ...reste),
);
const film = fixture('conforme');
prompts.thumbnail = read('src/public/prompt-miniature.txt').trim();
beforeEach(async () => {
  records.clear();
  codex.mockReset();
  await p.importText(film);
});
test('un résultat en vol ne peut ni changer de film ni écraser son remplaçant', async () => {
  const id = p.pkg.id;
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  const run = vi.spyOn(p, 'runJob').mockImplementationOnce(() => {
    started.resolve();
    return pending.promise;
  });
  const job = p.runOne('char:MAELLE');
  await started.promise;
  try {
    expect(await p.importText(film.replace('La Robe Volée', 'Film B'))).toBeNull();
    await p.open(null);
    expect(p.pkg.id).toBe(id);
  } finally {
    pending.resolve(true);
    await job;
    run.mockRestore();
  }
});
test('un second TikTok sans vidéo ni sous-titres ne joint rien du premier', async () => {
  Object.assign(draft.d, { id: 'a', transcript: 'ancien', frames: [{ data: 'ancien' }], chatUrl: 'ancien' });
  readTikTok.mockResolvedValue({ info: { desc: 'Film B', author: '', duration: 0 }, subs: [] });
  await draft.fetchTikTok('https://www.tiktok.com/@b/video/2');
  expect(draft.firstMessage()).toContain('Film B');
  expect(draft.firstMessage()).not.toContain('ancien');
  expect(draft.d.frames).toEqual([]);
  expect(draft.d.chatUrl).toBe('');
  expect(draft.d.id).not.toBe('a');
});

test('une référence absente et un cycle ne bloquent pas les scènes indépendantes', async () => {
  p.pkg.scenes = [1, 2, 3, 4, 5, 6].map((n, i) => ({ n, img: 'x', refs: ['scène 99', 'scène 1', 'scène 4', 'scène 3', 'scène 6', ''][i] }));
  p.pkg.chars = [];
  p.pkg.others = [];
  p.buildJobs();
  const order = [];
  const run = vi.spyOn(p, 'runJob').mockImplementation(async (j) => {
    order.push(j.n);
    p.ready[j.out] = true;
    records.set(`media${p.full(j.out)}`, new Blob(['X']));
    return true;
  });
  try {
    await p.runStep(2);
    expect(order).toEqual([6, 5]);
    for (const n of [1, 2, 3, 4]) expect(p.state.jobs[`img:${n}`].st).toBe('blocked');
    expect(p.running).toBe(false);
  } finally {
    run.mockRestore();
    p.stopFlag = true;
  }
}, 800);

test('100 scènes ne relisent pas les médias de tout le film après chaque image', async () => {
  const { get } = await import('../src/lib/db');
  p.pkg.scenes = Array.from({ length: 100 }, (_, i) => ({ n: i + 1, img: 'test', vid: 'test' }));
  p.pkg.chars = [];
  p.pkg.others = [];
  p.buildJobs();
  codex.mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  const save = vi.spyOn(p, 'saveFile').mockResolvedValue();
  get.mockClear();
  try {
    await p.runStep(2);
    expect(p.stepDone(2)).toBe(true);
    expect(get.mock.calls.length).toBeLessThanOrEqual(500);
  } finally {
    save.mockRestore();
  }
});
test('une page d’erreur ne devient jamais une planche et ne relance pas une commande déjà envoyée', async () => {
  codex.mockReset().mockResolvedValue({ ok: true, results: [{ url: 'data:text/html,erreur' }] });
  await p.runOne('char:MAELLE');
  expect(p.ready['char:MAELLE']).toBe(false);
  expect(p.state.jobs['char:MAELLE'].st).toBe('err');
  expect(codex).toHaveBeenCalledTimes(1);
});
test('une transaction refusée ne publie ni fichier ni succès et ne commande pas deux images', async () => {
  const { commit } = await import('../src/lib/db');
  commit.mockRejectedValueOnce(new Error('disque plein'));
  codex.mockReset().mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  const save = vi.spyOn(p, 'saveFile');
  try {
    await p.runOne('char:MAELLE');
    expect(commit.mock.lastCall[0].map(([store]) => store)).toEqual(['media', 'state']);
    expect(p.ready['char:MAELLE']).toBe(false);
    expect(p.state.jobs['char:MAELLE'].err).toBe('disque plein');
    expect(save).not.toHaveBeenCalled();
    expect(codex).toHaveBeenCalledTimes(1);
  } finally {
    save.mockRestore();
  }
});
const png = new Blob(['img'], { type: 'image/png' });
test('rouvrir le film ne relance pas le contrôle visuel de la même prise enregistrée dans Electron', async () => {
  const { commit } = await import('../src/lib/db');
  const id = p.pkg.id;
  const key = p.full('scene:1');
  const media = { id: 'meme-prise' };
  const studio = window.studio;
  window.studio = { ...studio, projets: { medias: vi.fn(async (cles) => cles.map((k) => (k === key ? media : undefined))) } };
  commit.mockImplementationOnce(async (writes) => {
    for (const [s, k, v] of writes) records.set(s + k, v);
    return new Map([[key, '/media/' + media.id]]);
  });
  try {
    await p.replaceMedia('scene:1', png);
    const avant = p.urls['scene:1'];
    await p.open(null);
    await p.open(id);
    expect(p.urls['scene:1']).toBe('/media/' + media.id);
    expect(avant).toBe(p.urls['scene:1']);
    expect(window.studio.projets.medias).toHaveBeenCalledTimes(1);
  } finally {
    window.studio = studio;
  }
});
test('deux versions de même titre conservent leurs propres scènes et dossiers', async () => {
  const id = p.pkg.id;
  const folder = p.folder;
  await p.replaceMedia('scene:1', png);
  await p.importText(film.replace('Une loge', 'Une plage'));
  expect(p.pkg.id).not.toBe(id);
  expect(p.folder).not.toBe(folder);
  expect(p.ready['scene:1']).toBe(false);
  await p.open(id);
  expect(p.ready['scene:1']).toBe(true);
  expect(p.producer('scene:1').prompt).toContain('Une loge');
});
test('deux Maëlle restent indépendantes, une reprise explicite copie la planche', async () => {
  const id = p.pkg.id;
  await p.replaceMedia('char:MAELLE', png);
  await p.importText(film.replace('La Robe Volée', 'Film B').replace('framboise', 'poire'));
  expect(p.ready['char:MAELLE']).toBe(false);
  await p.copySheets(id);
  expect(p.ready['char:MAELLE']).toBe(true);
  expect(p.full('char:MAELLE')).not.toBe(`${id}:char:MAELLE`);
});
test('remplacer une planche invalide aussi les vidéos indirectes après réouverture', async () => {
  for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2']) await p.replaceMedia(key, png);
  records.set(`media${p.full('video:2')}`, new Blob(['clip']));
  await p.refresh();
  expect(p.ready['video:2']).toBe(true);
  await p.replaceMedia('char:MAELLE', png);
  await p.open(p.pkg.id);
  expect(p.ready['char:INES']).toBe(true);
  for (const key of ['scene:1', 'scene:2', 'video:2']) expect(p.ready[key]).toBe(false);
});
test('une ancienne planche sans prompt reste récupérable sans rattachement automatique', async () => {
  records.set('mediachar:MAELLE', png);
  p.pkg.chars[0].sheet = '';
  p.buildJobs();
  expect((await p.readyState(p.producer('char:MAELLE'))).blocked).toBeTruthy();
  expect(await p.has('char:MAELLE')).toBe(false);
  await p.copySheets('legacy');
  expect(await p.has('char:MAELLE')).toBe(true);
  expect(records.has('mediachar:MAELLE')).toBe(true);
  expect(p.producer('mini').refs).toContain('char:MAELLE');
});

// Une vidéo prend jusqu'à 15 minutes sur le site : la redemander quand elle est peut-être déjà prête double l'attente.
test('un délai dépassé garde l’heure d’envoi et propose de récupérer, sans redemander', async () => {
  codex.mockReset().mockResolvedValue({ ok: false, error: 'Délai dépassé sans résultat (8 min)', code: 'delai' });
  await p.runOne('char:MAELLE');
  const s = p.state.jobs['char:MAELLE'];
  expect(s.st).toBe('err');
  expect(s.err).toMatch(/non reçue après 8 min/);
  expect(s.sent).toBeGreaterThan(0);
  const { remedies } = await import('../src/lib/refs');
  expect(remedies(s.code, 'Codex', s.pendingResult)[0].action).toBe('collect');
});
test('récupérer un résultat ne renvoie pas le prompt au site', async () => {
  p.state.jobs['char:MAELLE'] = { st: 'err', sent: 123, request: { id: 'unique' } };
  codex.mockReset().mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  const save = vi.spyOn(p, 'saveFile').mockResolvedValue();
  try {
    await p.collectOne('char:MAELLE');
    expect(codex.mock.calls.map(([m]) => m.cmd)).toEqual(['collect']);
    expect(codex.mock.calls[0][0]).toEqual({ cmd: 'collect', requestId: 'unique' });
    expect(codex.mock.calls[0][0]).not.toHaveProperty('prompt');
    expect(p.ready['char:MAELLE']).toBe(true);
    expect(p.state.jobs['char:MAELLE'].st).toBe('done');
  } finally {
    save.mockRestore();
  }
});
test('si la copie locale est absente, la tâche reste à régler avec la marche à suivre', async () => {
  p.state.jobs['char:MAELLE'] = { st: 'err', sent: 123, request: { id: 'unique' } };
  codex.mockReset().mockResolvedValue({ ok: false, error: 'La copie est indisponible.' });
  await p.collectOne('char:MAELLE');
  expect(p.ready['char:MAELLE']).toBe(false);
  await p.open(p.pkg.id);
  expect(p.state.jobs['char:MAELLE']).toMatchObject({
    st: 'err',
    err: 'La copie est indisponible.',
    collectionFailed: true,
    lastCollection: expect.any(Number),
    pendingResult: true,
    request: { id: 'unique' },
  });
  expect(codex.mock.calls.map(([m]) => m.cmd)).toEqual(['collect']);
  expect(p.running).toBe(false);
});
// Le studio fermé pendant une génération : la demande est partie, le site a peut-être fini.
test('une tâche envoyée puis interrompue par la fermeture du studio est signalée, pas remise « à faire »', async () => {
  const id = p.pkg.id;
  records.set(`state${id}`, { jobs: { 'vid:1': { st: 'run', sent: 123 }, 'img:1': { st: 'run' } } });
  await p.open(id);
  expect(p.state.jobs['vid:1']).toMatchObject({ st: 'err', sent: 123 });
  expect(p.state.jobs['vid:1'].err).toMatch(/^Interrompue/);
  // Jamais envoyée : rien à récupérer, elle repart simplement
  expect(p.state.jobs['img:1']).toEqual({});
});
// Une demande partie ne s'annule pas sur le site : on laisse finir la tâche en cours, on ne lance pas la suivante.
test('« Arrêter après cette tâche » garde le fichier en cours et ne lance pas la suite', async () => {
  const done = [];
  const run = vi.spyOn(p, 'runJob').mockImplementation(async (j) => {
    done.push(j.id);
    p.pauseAfter();
    p.ready[j.out] = true;
    records.set(`media${p.full(j.out)}`, new Blob(['X']));
    return true;
  });
  try {
    await p.runStep(1);
    expect(done).toEqual(['char:MAELLE']);
    expect(p.ready['char:MAELLE']).toBe(true);
    expect(p.state.jobs['char:INES']?.st).toBeUndefined();
    expect(p.pausing).toBe(false);
  } finally {
    run.mockRestore();
  }
});
test('préparer le montage laisse une trace : la marche à suivre reste affichée après le message éphémère', async () => {
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue();
  try {
    // Sans toutes les vidéos, rien n'est écrit : annoncer « fichiers prêts » serait faux
    await p.exportMontage();
    expect(p.state.exported).toBeUndefined();
    for (const n of [1, 2, 3]) records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: 'video/mp4' }));
    await p.refresh();
    await p.exportMontage();
    expect(p.state.exported).toBeGreaterThan(0);
  } finally {
    validate.mockRestore();
    out.mockRestore();
  }
});
test('le montage réécrit tous les clips du film, dont le WebM, avant les scripts', async () => {
  for (const n of [1, 2, 3])
    records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: n === 2 ? 'video/webm' : 'video/mp4' }));
  await p.refresh();
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue();
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.exportMontage();
    expect(out.mock.calls.map(([name]) => name)).toEqual([
      '01-scene.mp4',
      '02-scene.webm',
      '03-scene.mp4',
      'sous-titres.srt',
      'sous-titres.ass',
      // Sans elle, le script incrusterait une autre police que celle de l'aperçu.
      'polices/Poppins-ExtraBold.ttf',
      'montage.bat',
      'montage.sh',
    ]);
    // Chrome renomme les téléchargements text/plain en .txt, ce qui arrête l’export avant les scripts.
    for (const [, blob] of [out.mock.calls.at(3), ...out.mock.calls.slice(-2)]) expect(blob.type).toBe('application/octet-stream');
    for (const [, blob] of out.mock.calls.slice(-2)) {
      const script = await blob.text();
      expect(script).toContain('02-scene.webm');
      expect(script).not.toContain('??-scene.mp4');
    }
  } finally {
    validate.mockRestore();
    out.mockRestore();
  }
});
test('un ancien film avec musique s’ouvre, se règle et s’exporte sans elle, et garde son fichier jusqu’à sa suppression', async () => {
  const id = p.pkg.id;
  const piste = p.full('music');
  const ancien = { font: 9, marginV: 85, outline: 1, yellow: true, mots: false, music: 'mp3', volume: 15, duck: true, fade: true };
  records.set(`state${id}`, { jobs: {}, mix: ancien, musicTitle: 'piste.mp3' });
  records.set(`media${piste}`, new Blob(['piste']));
  for (const n of [1, 2, 3]) records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: 'video/mp4' }));
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue();
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.open(id);
    await p.exportMontage();
    expect(p.montageError).toBe('');
    // Ouvrir et exporter ne réécrivent pas l’ancien réglage : seul un enregistrement le remplace.
    expect(records.get(`state${id}`).mix).toEqual(ancien);
    const ass = await out.mock.calls.find(([name]) => name === 'sous-titres.ass')[1].text();
    expect(ass).toMatch(/^Dialogue: .*,Mots,/m);
    expect(ass).not.toContain('&H0000FFFF');
    expect(out.mock.calls.map(([name]) => name).filter((name) => /musique/.test(name))).toEqual([]);
    expect(await p.setMix(p.mix)).toBe(true);
    expect(records.get(`state${id}`).mix).toEqual({ font: 10, marginV: 85, outline: 1, couper: true });
    expect(records.get(`state${id}`)).not.toHaveProperty('musicTitle');
    // Effacer un fichier du créateur sans qu’il l’ait demandé serait irréversible.
    expect(records.has(`media${piste}`)).toBe(true);
  } finally {
    validate.mockRestore();
    out.mockRestore();
  }
});
test('les scripts reçoivent le gain de chaque scène, et partent quand même si le Studio ne peut pas mesurer', async () => {
  for (const n of [1, 2, 3]) records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: 'video/mp4' }));
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue();
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  const gains = vi.fn().mockResolvedValueOnce([1.5, -2, 0]).mockRejectedValue(new Error('Outils indisponibles'));
  const pont = globalThis.studio;
  globalThis.studio = { ...pont, montage: { gains } };
  const script = () => out.mock.calls.findLast(([nom]) => nom === 'montage.sh')[1].text();
  try {
    await p.exportMontage();
    expect(gains).toHaveBeenCalledWith(p.pkg.id, [1, 2, 3]);
    expect(await script()).toMatch(/01-scene\.mp4\) gain=1\.5 .*;;\s+02-scene\.mp4\) gain=-2 .*;;\s+03-scene\.mp4\) gain=0 .*;;/);
    // Le montage manuel est le recours quand les outils du Studio manquent : l’en priver le rendrait inutile.
    await p.exportMontage();
    expect(p.montageError).toBe('');
    expect(await script()).toContain('01-scene.mp4) gain=0 ');
  } finally {
    globalThis.studio = pont;
    validate.mockRestore();
    out.mockRestore();
  }
});
test('un fichier manquant empêche de livrer des scripts incomplets', async () => {
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.exportMontage();
    expect(out).not.toHaveBeenCalled();
  } finally {
    out.mockRestore();
  }
});
test('une copie incomplète ou renommée ne confirme jamais le montage', async () => {
  const terminer = vi
    .fn()
    .mockResolvedValueOnce({ id: 1, nom: '01-scene.mp4', taille: png.size + 1 })
    .mockResolvedValueOnce({ id: 2, nom: 'autre.mp4', taille: png.size });
  const ancien = window.studio.telechargements;
  window.studio.telechargements = { ouvrir: async () => 'id', bloc: async () => {}, annuler: async () => {}, terminer };
  try {
    for (let i = 0; i < 2; i++) await expect(p.writeOut('01-scene.mp4', png)).rejects.toThrow('01-scene.mp4');
  } finally {
    window.studio.telechargements = ancien;
  }
});

test('le MP4 du TikTok sans vidéo complète le même brouillon avec ses sous-titres', async () => {
  draft.reset();
  Object.assign(draft.d, { id: 'tt', url: 'https://www.tiktok.com/@a/video/1', transcript: 'bonjour' });
  const frames = vi.spyOn(draft, 'makeFrames').mockResolvedValue();
  try {
    window.confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    try {
      await draft.dropVideo(new Blob(['autre']));
      expect(frames).not.toHaveBeenCalled();
      await draft.dropVideo(new Blob(['mp4']));
    } finally {
      delete window.confirm;
    }
    expect(draft.d.id).toBe('tt');
    expect(draft.d.transcript).toBe('bonjour');
    expect(records.has('mediadraft:tt:video')).toBe(true);
  } finally {
    frames.mockRestore();
    draft.reset();
  }
});
test('une lecture vidéo refusée ne mélange pas deux brouillons', async () => {
  const { get } = await import('../src/lib/db');
  Object.assign(draft.d, { id: 'a', url: 'A' });
  draft.setVideo(new Blob(['A']));
  const src = draft.videoUrl;
  get.mockResolvedValueOnce({ id: 'b', url: 'B' }).mockRejectedValueOnce(new Error('lecture'));
  await draft.open('b');
  expect([draft.d.id, draft.videoUrl]).toEqual(['a', src]);
  draft.reset();
});
test('un MP4 illisible ne remplace ni la vidéo ni le brouillon précédent', async () => {
  draft.reset();
  Object.assign(draft.d, { id: 'a', url: 'A' });
  draft.setVideo(new Blob(['A']));
  const src = draft.videoUrl;
  const frames = vi.spyOn(draft, 'makeFrames').mockRejectedValue(new Error('illisible'));
  try {
    await expect(draft.useVideo(new Blob(['B']), false)).rejects.toThrow('illisible');
    expect([draft.d.id, draft.videoUrl, records.size]).toEqual(['a', src, 1]);
  } finally {
    frames.mockRestore();
    draft.reset();
  }
});
test('une panne de lecture des aperçus ne transfère pas les validations du film précédent', async () => {
  const { get } = await import('../src/lib/db');
  const b = await p.importText(film.replace('La Robe Volée', 'Film B'));
  const a = await p.importText(film);
  await p.replaceMedia('scene:1', png);
  const src = p.urls['scene:1'];
  get
    .mockResolvedValueOnce(records.get(`pkgs${b}`))
    .mockResolvedValueOnce({ jobs: {} })
    .mockRejectedValueOnce(new Error('lecture'));
  await p.open(b);
  expect([p.pkg.id, p.ready['scene:1'], p.urls['scene:1']]).toEqual([a, true, src]);
});
test('un échec avant envoi ne laisse pas une génération fantôme', async () => {
  const { put } = await import('../src/lib/db');
  put.mockRejectedValueOnce(new Error('disque plein'));
  codex.mockClear();
  await p.runOne('char:MAELLE');
  expect(codex).not.toHaveBeenCalled();
  expect(p.running).toBe(false);
  expect(p.state.jobs['char:MAELLE'].st).toBe('err');
});
test('un ancien résultat web ne doit jamais déclencher un nouvel envoi à Codex', async () => {
  p.state.jobs['char:MAELLE'] = { st: 'err', pendingResult: true, request: { id: 'ancien', tab: 42 } };
  await p.saveState();
  await p.open(p.pkg.id);
  await p.collectOne('char:MAELLE');
  expect(codex).not.toHaveBeenCalled();
  expect(p.state.jobs['char:MAELLE'].err).toMatch(/à la main/);
});
test.each(['claude', 'chatgpt'])('%s enregistre le package sans remplacer le film en production', async (writer) => {
  const id = p.pkg.id;
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  const run = vi.spyOn(p, 'runJob').mockImplementationOnce(() => {
    started.resolve();
    return pending.promise;
  });
  const job = p.runOne('char:MAELLE');
  await started.promise;
  try {
    const newId = await p.importText(film.replace('La Robe Volée', 'Film B'), writer);
    expect(records.get(`pkgs${newId}`)?.title).toBe('Film B');
    expect(p.pkg.id).toBe(id);
  } finally {
    pending.resolve(true);
    await job;
    run.mockRestore();
  }
});
test('arrêter pendant la sauvegarde juste avant envoi empêche encore la commande', async () => {
  const { put } = await import('../src/lib/db');
  put.mockResolvedValueOnce().mockImplementationOnce(async () => p.stopAll());
  codex.mockReset().mockResolvedValue({ ok: false, error: 'commande envoyée' });
  await p.runOne('char:MAELLE');
  expect(codex).not.toHaveBeenCalled();
  expect(p.state.jobs['char:MAELLE'].sent).toBeUndefined();
});
test('deux films au même prompt ne partagent jamais une demande à récupérer', async () => {
  codex.mockReset().mockResolvedValue({ ok: false, error: 'Délai dépassé sans résultat (8 min)', code: 'delai' });
  await p.runOne('char:MAELLE');
  const first = codex.mock.calls[0][0].requestId;
  await p.importText(film);
  await p.runOne('char:MAELLE');
  const second = codex.mock.calls[1][0].requestId;
  expect(first).toBeTruthy();
  expect(second).not.toBe(first);
  await p.open(p.pkg.id);
  await p.collectOne('char:MAELLE');
  expect(codex.mock.lastCall[0]).toMatchObject({ cmd: 'collect', requestId: second });
});
test('un délai dépassé ne perd pas sa demande en continuant la file ou en relançant l’étape', async () => {
  codex.mockReset().mockResolvedValue({ ok: false, error: 'Délai dépassé sans résultat (8 min)', code: 'delai' });
  await p.runStep(1);
  await p.runStep(1);
  expect(codex).toHaveBeenCalledTimes(1);
});
test('la reprise de copie reste compréhensible dans le Studio, même dans un ancien journal', async () => {
  const { copyFailure, restoreCopyMessage } = await import('../src/lib/delivery');
  const stale = 'Ouvre le Studio pour enregistrer ce fichier.';
  const message = copyFailure(stale);
  expect(message).not.toContain('Ouvre le Studio');
  expect(message).toContain('« Copier les images et vidéos »');
  expect(copyFailure('Accès refusé.')).toContain('Accès refusé. Vérifie');
  expect(copyFailure('Accès refusé.')).not.toMatch(/\.\)|\.\./);
  expect(
    restoreCopyMessage(
      `Fichier gardé dans le Studio. Vérifie le dossier puis clique sur « Enregistrer les médias dans le dossier » dans « Fichiers du film » (${stale}).`,
    ),
  ).toBe(message);
  expect(restoreCopyMessage('Autre erreur.')).toBe('Autre erreur.');
});
test('si le dossier refuse la copie, le film garde sa vidéo et le journal désigne le bouton de reprise', async () => {
  const { activity } = await import('../src/lib/feedback.svelte');
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue(6);
  const output = vi.spyOn(p, 'saveFile').mockRejectedValueOnce(new Error('Accès refusé'));
  try {
    await p.replaceMedia('video:1', new Blob(['clip'], { type: 'video/mp4' }));
    expect(await (await p.media('video:1')).text()).toBe('clip');
    const incident = activity.entries.find((e) => e.filmId === p.pkg.id && e.error);
    expect(incident?.text).toContain('Accès refusé');
    expect(incident.text).toContain('« Copier les images et vidéos »');
    await p.open(p.pkg.id);
    expect(p.state.copyMissing).toBe(true);
    output.mockResolvedValue(undefined);
    await p.saveAll();
    await p.open(p.pkg.id);
    expect(p.state.copyMissing).toBeUndefined();
  } finally {
    output.mockRestore();
    validate.mockRestore();
  }
});

test('remplacer une vidéo rend les anciens scripts caducs même si toutes les vidéos sont prêtes', async () => {
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue();
  try {
    p.state.exported = 1;
    await p.replaceMedia('video:1', new Blob(['clip'], { type: 'video/webm' }));
    await p.open(p.pkg.id);
    expect(p.state.exported).toBeUndefined();
  } finally {
    validate.mockRestore();
  }
});

test('une panne après enregistrement renvoie le film déjà créé sans remplacer le film actif', async () => {
  const { get } = await import('../src/lib/db');
  const current = p.pkg.id;
  get.mockRejectedValueOnce(new Error('lecture interrompue'));
  const saved = await p.importText(film.replace('La Robe Volée', 'Film B'));
  expect(records.get(`pkgs${saved}`)?.title).toBe('Film B');
  expect(p.pkg.id).toBe(current);
  await p.open(saved);
  expect(p.pkg.id).toBe(saved);
});

test('un résultat reçu mais non téléchargé reste récupérable sans renvoyer le prompt', async () => {
  codex.mockReset().mockResolvedValue({ ok: true, results: [{ url: 'blob:inaccessible' }] });
  await p.runStep(1);
  await p.open(p.pkg.id);
  await p.runStep(1);
  expect(codex).toHaveBeenCalledTimes(1);
  expect(p.state.jobs['char:MAELLE'].pendingResult).toBe(true);
});

test('après un délai sur Refaire, garder la planche précédente débloque la suite sans nouvelle commande', async () => {
  const id = 'char:MAELLE';
  await p.replaceMedia(id, png);
  codex.mockReset().mockResolvedValue({ ok: false, error: 'Délai dépassé sans résultat (8 min)', code: 'delai' });
  await p.runOne(id);
  await p.open(p.pkg.id);
  const { problemGroups } = await import('../src/lib/refs');
  expect(problemGroups(p.jobs, p.ready, p.st).map((g) => g.job.id)).toContain(id);
  await p.keepPrevious(id);
  await p.open(p.pkg.id);
  expect(p.ready[id]).toBe(true);
  expect(p.state.jobs[id].st).toBe('done');
  expect(codex).toHaveBeenCalledTimes(1);
});

test('la liste distingue les planches utilisables des anciennes prises et des planches partagées', async () => {
  const { keys } = await import('../src/lib/db');
  const { projects, loadProjects } = await import('../src/lib/production.svelte');
  const id = p.pkg.id;
  const media = ['char:INES', `${id}:char:MAELLE`, `${id}:char:ANNA`, `${id}:scene:1`];
  records.set(`state${id}`, { stale: { 'char:ANNA': true } });
  keys.mockImplementation(async (store) => ({ pkgs: [id], state: [], media })[store]);
  try {
    await loadProjects();
    expect(projects.list[0].sheets).toEqual(['char:MAELLE']);
    expect(projects.sharedSheets).toEqual(['char:INES']);
  } finally {
    keys.mockImplementation(async () => []);
    await loadProjects();
  }
});

test('un montage enregistré ne paraît pas prêt si un clip a disparu du disque', async () => {
  const { keys } = await import('../src/lib/db');
  const { projects, loadProjects } = await import('../src/lib/production.svelte');
  const id = p.pkg.id;
  records.set(`state${id}`, { exported: 1, jobs: { 'vid:1': { st: 'done' }, 'vid:2': { st: 'done' }, 'vid:3': { st: 'done' } } });
  keys.mockImplementation(async (store) => ({ pkgs: [id], state: [], media: [`${id}:video:1`, `${id}:video:3`] })[store]);
  try {
    await loadProjects();
    expect(projects.list[0].status).toBe('Production · 2 vidéos sur 3');
  } finally {
    keys.mockImplementation(async () => []);
  }
});

test('un film dont le MP4 existe passe parmi les terminés, sans l’ouvrir', async () => {
  const { keys } = await import('../src/lib/db');
  const { projects, loadProjects } = await import('../src/lib/production.svelte');
  const id = p.pkg.id;
  const ancien = window.studio.montage;
  records.set(`state${id}`, { jobs: {} });
  keys.mockImplementation(async (store) => ({ pkgs: [id], state: [], media: [1, 2, 3].map((n) => `${id}:video:${n}`) })[store]);
  try {
    window.studio.montage = { etat: async (projet) => ({ projet, film: { jeton: 'j' } }) };
    await loadProjects();
    expect(projects.list[0].status).toBe('Film prêt');
    // Un moteur qui ne répond pas ne doit ni bloquer la liste ni annoncer un film.
    window.studio.montage = { etat: async () => Promise.reject(new Error('Moteur arrêté')) };
    await loadProjects();
    expect(projects.list[0].status).toBe('Vidéos prêtes · montage à préparer');
  } finally {
    window.studio.montage = ancien;
    keys.mockImplementation(async () => []);
    await loadProjects();
  }
});

test('la liste suit une adaptation enregistrée sans redemander une proposition déjà écrite', async () => {
  const { keys } = await import('../src/lib/db');
  const { projects, loadProjects } = await import('../src/lib/production.svelte');
  draft.reset();
  draft.d.transcript = 'Une robe';
  keys.mockImplementation(async (store) => (store === 'state' ? [`draft:${draft.d.id}`] : []));
  try {
    await draft.save();
    draft.d.phase = 'chat';
    await draft.save();
    expect(projects.list[0].status).toMatch(/proposition à relire/);
    draft.d.phase = 'done';
    await draft.save();
    await loadProjects();
    expect(projects.list[0].status).toMatch(/Package généré/);
  } finally {
    keys.mockImplementation(async () => []);
    draft.reset();
  }
});

test('un clip plus court décale les répliques suivantes dans le SRT et l’aperçu sans changer la commande Grok', async () => {
  for (const n of [1, 2, 3]) records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: 'video/mp4' }));
  await p.refresh();
  const validate = vi
    .spyOn(await import('../src/lib/media'), 'validateMedia')
    .mockResolvedValueOnce(4)
    .mockResolvedValueOnce(6)
    .mockResolvedValueOnce(10);
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.exportMontage();
    const srt = await out.mock.calls.find(([name]) => name === 'sous-titres.srt')[1].text();
    expect(srt).toContain('00:00:04,200 --> 00:00:09,800');
    expect(srt).toContain('00:00:10,200 --> 00:00:19,800');
    expect(p.timeline.map((s) => s.dur)).toEqual([4, 6, 10]);
    expect(p.pkg.scenes[0].dur).toBe(6);
    validate.mockResolvedValueOnce(0.25);
    await p.replaceMedia('video:1', new Blob(['court'], { type: 'video/mp4' }));
    expect(p.timeline[0].dur).toBe(0.25);
    expect(p.timeline[0].vid).toBe('');
    expect(p.pkg.scenes[0].vid).not.toBe('');
  } finally {
    validate.mockRestore();
    out.mockRestore();
  }
});

test('sans sélecteur de dossier, indiquer comment garder ensemble les fichiers du montage', async () => {
  const { issue } = await import('../src/lib/feedback.svelte');
  await p.chooseOutDir();
  expect(issue.text).toContain('Téléchargements');
});

test('Codex reçoit les références du film rouvert pour les planches, scènes et miniatures, sans onglet partagé', async () => {
  const id = p.pkg.id;
  codex.mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  await p.runStep(1);
  await p.importText(film);
  await p.replaceMedia('char:MAELLE', new Blob(['autre'], { type: 'image/png' }));
  await p.open(id);
  await p.runStep(2);
  expect(p.stepDone(2)).toBe(true);
  // Le créateur juge ses images avant de payer une affiche : le lot des images ne la demande jamais.
  expect(codex.mock.calls).toHaveLength(5);
  expect(p.ready.mini).toBe(false);
  expect(p.scenesReady && p.miniatureAFaire).toBe(true);
  expect(p.imagesReady).toBe(false);
  expect(p.blockedReason(3)).toContain('ta miniature');
  await p.runStep(4);
  expect(p.imagesReady).toBe(true);
  expect(codex.mock.calls).toHaveLength(6);
  for (const [command] of codex.mock.calls) {
    expect(command.cmd).toBe('run');
    for (const f of command.files) expect(f.data).toBe('data:image/png;base64,QQ==');
  }
  expect(codex.mock.calls[2][0].files.length).toBeGreaterThan(0);
  expect(codex.mock.calls.some(([cmd]) => cmd.prompt.includes(p.jobs.find((j) => j.group === 'mini').prompt))).toBe(true);
});

test('un film réglé sur HappyWan avant son retrait produit ses vidéos avec Grok', async () => {
  // Sans nettoyage, ces films garderaient un moteur disparu et l'étape 3 ne lancerait plus rien.
  const id = p.pkg.id;
  for (const j of p.jobs) if (j.kind === 'image') await p.replaceMedia(j.out, png);
  await p.approveImages();
  records.set(`state${id}`, { ...records.get(`state${id}`), videoProvider: 'happywan' });
  await p.open(id);
  expect(p.state).not.toHaveProperty('videoProvider');
  const run = vi.spyOn(p, 'runJob').mockResolvedValue(true);
  try {
    await p.runOne('vid:1');
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ id: 'vid:1', kind: 'video' }));
  } finally {
    run.mockRestore();
  }
});

test('ni une carte ni la file ne peuvent sauter les planches, la miniature ou la validation avant Grok', async () => {
  const run = vi.spyOn(p, 'runJob').mockResolvedValue(true);
  try {
    await p.replaceMedia('char:MAELLE', png);
    await p.runOne('img:1');
    expect(run).not.toHaveBeenCalled();
    for (const key of ['char:INES', 'scene:1', 'scene:2', 'scene:3']) await p.replaceMedia(key, png);
    await p.approveImages();
    await p.runOne('vid:1');
    await p.runStep(3);
    expect(run).not.toHaveBeenCalled();
    await p.replaceMedia('mini', png);
    await p.runOne('vid:1');
    await p.runStep(3);
    expect(run).not.toHaveBeenCalled();
    await p.approveImages();
    await p.open(p.pkg.id);
    await p.runOne('vid:1');
    expect(run).toHaveBeenCalledTimes(1);
    await p.replaceMedia('mini', png);
    await p.open(p.pkg.id);
    await p.runStep(3);
    expect(run).toHaveBeenCalledTimes(1);
  } finally {
    run.mockRestore();
  }
});

test('une vidéo encore attendue chez Grok empêche de lancer Codex même depuis une carte', async () => {
  p.state.jobs['vid:1'] = { st: 'err', pendingResult: true };
  codex.mockReset().mockResolvedValue({ ok: false, submitted: false, error: 'arrêt' });
  await p.runOne('char:MAELLE');
  await p.runStep(1);
  expect(codex).not.toHaveBeenCalled();
});

test('les images générées ou remplacées restent dans le studio, seul le clic écrit la scène choisie', async () => {
  const write = vi.spyOn(p, 'writeOut').mockResolvedValue();
  const ask = vi.spyOn(p, 'dirReady').mockResolvedValue(true);
  codex.mockReset().mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  try {
    await p.runStep(1);
    await p.runStep(2);
    await p.replaceMedia('scene:2', new Blob(['retouche'], { type: 'image/webp' }));
    await p.open(p.pkg.id);
    expect(p.stepDone(2)).toBe(true);
    expect(write).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
    await p.downloadImage('img:2');
    expect(write).toHaveBeenCalledTimes(1);
    const [name, blob] = write.mock.calls[0];
    expect(name).toBe('02-scene-image.webp');
    expect(await blob.text()).toBe('retouche');
    await p.replaceMedia('char:MAELLE', png);
    await p.downloadImage('img:2');
    expect(write).toHaveBeenCalledTimes(1);
  } finally {
    ask.mockRestore();
    write.mockRestore();
  }
});

test('une référence supprimée entre la vérification et l’envoi ne doit pas produire une image différente', async () => {
  const job = p.jobs.find((j) => j.id === 'img:1');
  expect(job.refs.length).toBeGreaterThan(0);
  await expect(p.filesFor(job)).rejects.toThrow(/Référence manquante/);
  expect(codex).not.toHaveBeenCalled();
});
// L’ancien modèle de message n’a plus d’écran : encore appliqué, il ajouterait à chaque vidéo un texte impossible à retirer.
test('Grok reçoit le prompt de la scène tel quel, même si un ancien modèle de message traîne', async () => {
  const { settings } = await import('../src/lib/settings.svelte');
  const job = p.producer('video:1');
  const prompt = 'Slow  tracking shot. $& {scene}\nThe scarf catches the light.';
  try {
    settings.botTemplate = 'Plan {scene} en {duree} s\n{prompt}';
    expect(p.messageFor({ ...job, prompt }, ['image', 'planche'])).toBe(prompt);
  } finally {
    delete settings.botTemplate;
  }
});

test('la référence de raccord vient du clip du film et reste facultative si le plan manque ou devient périmé', async () => {
  const { settings } = await import('../src/lib/settings.svelte');
  const frames = await import('../src/lib/frames');
  const frame = vi.spyOn(frames, 'continuityFrame').mockResolvedValue('data:image/jpeg;base64,QQ==');
  try {
    for (const j of p.jobs) if (j.kind === 'image') records.set(`media${p.full(j.out)}`, png);
    const clip = new Blob(['uniquement celui de ce film']);
    records.set(`media${p.full('video:1')}`, clip);
    const j = p.producer('video:2');
    const first = await p.filesFor(p.producer('video:1'));
    expect(first.files.map((f) => f.name)).toEqual(['scene-1.png', 'char-maelle.png']);
    const { files, names } = await p.filesFor(j);
    expect(frame).toHaveBeenCalledWith(clip, 0.9);
    // Une fin coupée du film ne sert pas de raccord : la suite repart d’une image que le spectateur a vue.
    p.ready['video:1'] = true;
    p.urls['video:1'] = 'blob:raccord';
    p.voix['blob:raccord'] = [{ start: 0.5, end: 4 }];
    p.state.clipSeconds = { 'video:1': 6 };
    await p.filesFor(j);
    expect(frame.mock.lastCall[1]).toBeCloseTo(130 / 30 / 6);
    expect(files.map((f) => f.name)).toEqual(['scene-2.png', 'char-maelle.png', 'char-ines.png', 'raccord-1.jpg']);
    expect(p.messageFor(j, names)).toBe(p.pkg.scenes[1].vid);
    expect(p.messageFor(j, names)).not.toContain('Ma robe');
    // Un ancien refus, sans écran pour revenir dessus, ferait changer les visages et les décors d’une scène à l’autre.
    settings.botRefs = settings.continuity = false;
    expect((await p.filesFor(j)).files).toHaveLength(4);
    p.state.stale = { 'video:1': true };
    expect((await p.filesFor(j)).files.at(-1).name).toBe('scene-1.png');
    expect(frame).toHaveBeenCalledTimes(3);
    p.pkg.scenes[1].cont = 'NOUVEAU DÉCOR';
    expect((await p.filesFor(j)).files).toHaveLength(3);
    records.delete(`media${p.full('scene:2')}`);
    await expect(p.filesFor(j)).rejects.toThrow(/Référence manquante/);
  } finally {
    frame.mockRestore();
    delete settings.botRefs;
    delete settings.continuity;
  }
});
test('le suivi distingue la connexion de l’envoi à Codex et disparaît même en cas d’échec', async () => {
  const stages = [];
  codex.mockImplementationOnce(async (_cmd, _signal, started) => {
    stages.push(p.progress['char:MAELLE'].stage);
    started('sent');
    stages.push(p.progress['char:MAELLE'].stage);
    return { ok: false, error: 'Interrompu' };
  });
  await p.runOne('char:MAELLE');
  expect(stages).toEqual(['Connexion à ChatGPT', expect.stringContaining('Demande envoyée à ChatGPT')]);
  expect(p.progress['char:MAELLE']).toBeUndefined();
});

test('la miniature de série remet le moment et la bonne planche à Codex, qui n’a pas lu le scénario', async () => {
  await p.importText(fixture('miniature'));
  codex.mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  await p.runStep(1);
  await p.runOne('mini');
  const { prompt, files } = codex.mock.calls.at(-1)[0];
  expect(prompt).toContain('Léandre découvre avec effroi la clé brisée.');
  // ChatGPT dessine le titre et le numéro : sans le texte exact, il les inventerait.
  expect(prompt).toContain('Titre à écrire : « La clé oubliée »');
  expect(prompt).toContain('Mention à écrire : « PARTIE 2 »');
  expect(prompt).toContain('9:16');
  // Le profil TikTok rogne en 3:4 : le titre et les visages doivent rester dans la partie visible.
  expect(prompt).toContain('entre 18 % et 75 %');
  expect(prompt).not.toMatch(/\n---\n|affiche de l’épisode précédent/);
  // Un titre posé par le Studio recouvrirait celui de l’affiche.
  expect(await (await p.media('mini')).text()).toBe('A');
  expect(files.map((file) => file.name)).toEqual(['char-leandre.png']);
});

describe('premier épisode d’une série : la miniature se choisit parmi trois affiches', () => {
  const trois = () =>
    fixture('miniature').replace(
      'la clé brisée.\n',
      'la clé brisée.\nAffiche 1 : Clé géante.\nAffiche 2 : Serrure en larmes.\nAffiche 3 : Pluie de clés.\n',
    );
  const affiche = (texte) => new Blob([texte], { type: 'image/png' });
  const minis = () => p.jobs.filter((j) => j.group === 'mini').map((j) => j.out);
  async function recevoir() {
    await p.importText(trois());
    for (const out of ['char:LEA', 'char:LEANDRE', 'scene:1']) if (p.producer(out)) await p.replaceMedia(out, png);
    for (const [out, texte] of [
      ['mini', 'un'],
      ['mini:2', 'deux'],
      ['mini:3', 'trois'],
    ])
      await p.replaceMedia(out, affiche(texte));
  }

  test('chaque affiche part avec sa seule idée : trois fois la même image ne laisserait rien à choisir', async () => {
    await p.importText(trois());
    codex.mockResolvedValue(pngCodex());
    await p.runStep(1);
    await p.runStep(2);
    codex.mockClear();
    await p.runStep(4);
    const idees = codex.mock.calls.map(([cmd]) => cmd.prompt.match(/Idée d’affiche : (.*)/)?.[1]).filter(Boolean);
    expect(idees).toEqual(['Clé géante.', 'Serrure en larmes.', 'Pluie de clés.']);
    expect(p.state.bilan.demandes.filter((d) => d.sortie.startsWith('mini'))).toHaveLength(3);
  });

  test('l’affiche choisie devient la miniature que la suite reprend, et les deux autres restent dans ses prises', async () => {
    await recevoir();
    expect(await p.choisirMiniature(2)).toBe(true);
    expect(minis()).toEqual(['mini']);
    expect(await (await p.media('mini')).text()).toBe('deux');
    expect(p.ready.mini).toBe(true);
    const prises = await Promise.all(p.takesFor('mini').map(async (cle) => (await p.takeFile(cle)).text()));
    expect(prises.sort()).toEqual(['trois', 'un']);
    // Refaire la miniature doit repartir de l’idée choisie, pas de la première.
    expect(p.producer('mini').prompt).toContain('Idée d’affiche : Serrure en larmes.');
    await p.open(p.pkg.id);
    expect(minis()).toEqual(['mini']);
    expect(p.producer('mini').prompt).toContain('Serrure en larmes.');
    expect(await p.media('mini:2')).toBeFalsy();
  });

  test('les vidéos attendent le choix, sinon la série partirait avec une affiche que personne n’a retenue', async () => {
    await recevoir();
    expect(p.imagesReady).toBe(true);
    await p.approveImages();
    expect(p.state.imagesApproved).toBeFalsy();
    expect(p.blockedReason(3)).toContain('Choisis d’abord ta miniature');
    await p.choisirMiniature(1);
    await p.approveImages();
    expect(p.state.imagesApproved).toBe(true);
    expect(p.blockedReason(3)).toBeUndefined();
  });

  test('une affiche déjà demandée se récupère avant le choix : elle compte peut-être déjà dans le quota', async () => {
    await recevoir();
    p.state.jobs['mini:3'] = { st: 'err', pendingResult: true, request: { id: 'attente' } };
    expect(await p.choisirMiniature(1)).toBe(false);
    expect(minis()).toHaveLength(3);
  });

  test('un réglage du titre vaut pour les trois affiches et garde leurs idées', async () => {
    await recevoir();
    await p.setThumbnail({ ...p.thumbnail, title: 'La serrure' });
    const consignes = p.propositions.map((j) => j.prompt);
    expect(consignes.every((c) => c.includes('« La serrure »'))).toBe(true);
    expect(consignes[2]).toContain('Pluie de clés.');
    // La couleur choisie est celle de la série : trois affiches de trois couleurs la feraient perdre une fois sur deux.
    await p.setThumbnail({ ...p.thumbnail, idee: `${p.thumbnail.idee} Couleur dominante : vert (#3f9b2a).` });
    for (const { prompt } of p.propositions) expect(prompt).toContain('#3f9b2a');
    expect(p.propositions[2].prompt).toContain('Pluie de clés.');
    await p.choisirMiniature(3);
    expect(p.thumbnail).toMatchObject({ title: 'La serrure', idee: 'Pluie de clés. Couleur dominante : vert (#3f9b2a).' });
  });

  test('une suite reprend l’affiche de la série : une seule image, même si le scénario propose des idées', async () => {
    await p.importText(trois());
    records.set(`state${p.pkg.id}`, { jobs: {}, affiche: 'La clé oubliée' });
    records.set(`media${p.pkg.id}:affiche`, png);
    await p.open(p.pkg.id);
    expect(minis()).toEqual(['mini']);
    expect(p.producer('mini').refs[0]).toBe('affiche');
  });

  test('une sauvegarde rend les trois affiches avant le choix, et le choix ensuite', async () => {
    const { unpackFilm } = await import('../src/lib/backup');
    const write = vi.spyOn(p, 'writeOut').mockResolvedValue();
    const restaurer = async () => {
      await p.backup();
      const { html, files } = await unpackFilm(write.mock.calls.at(-1)[1]);
      await p.importText(html, 'sauvegarde', undefined, files);
    };
    try {
      await recevoir();
      await restaurer();
      expect(minis()).toEqual(['mini', 'mini:2', 'mini:3']);
      expect(await (await p.media('mini:3')).text()).toBe('trois');
      await p.choisirMiniature(3);
      await restaurer();
      expect(minis()).toEqual(['mini']);
      expect(await (await p.media('mini')).text()).toBe('trois');
      expect(p.producer('mini').prompt).toContain('Pluie de clés.');
      expect(p.takesFor('mini')).toHaveLength(2);
    } finally {
      write.mockRestore();
    }
  });
});

test('un ancien package passe à l’affiche sans envoyer son ancien prompt ni perdre son image', async () => {
  expect(p.producer('mini').prompt).not.toContain('PROMPT MINIATURE');
  await p.replaceMedia('mini', png);
  const id = p.pkg.id;
  const options = { title: 'Où est ma robe ?', part: '', moment: 'Inès en larmes', refs: ['char:INES'] };
  await p.setThumbnail(options);
  await p.open(id);
  expect(p.ready.mini).toBe(true);
  expect(p.producer('mini').refs).toEqual(['char:INES']);
  expect(p.producer('mini').prompt).toContain('« Où est ma robe ? »');
  expect(p.producer('mini').prompt).toContain('Aucune mention.');
  expect(p.thumbnail.title).toBe(options.title);
  expect(codex).not.toHaveBeenCalled();
  p.state.jobs.mini = { st: 'err', pendingResult: true, request: { id: 'attente' } };
  await p.setThumbnail({ ...options, part: '3' });
  expect(p.thumbnail.part).toBe('');
});

test('une miniature ajoutée à un film qui n’en avait pas reste modifiable après sauvegarde et restauration', async () => {
  const { unpackFilm } = await import('../src/lib/backup');
  await p.importText(film.split('## 🖼️ MINIATURE')[0]);
  expect(p.producer('mini')).toBeUndefined();
  const options = {
    title: 'Le vol',
    part: '13',
    episode: '2',
    style: 'fire',
    badge: 'short',
    moment: 'Le cintre vide',
    idee: 'Un cintre géant, lettres en soie déchirée',
    refs: ['char:MAELLE'],
  };
  await p.setThumbnail(options);
  await p.replaceMedia('mini', png);
  const write = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.backup();
    const { html, files } = await unpackFilm(write.mock.calls[0][1]);
    const id = p.pkg.id;
    await p.importText(html, 'sauvegarde', undefined, files);
    expect(p.pkg.id).not.toBe(id);
    expect(p.thumbnail).toEqual(options);
    expect(p.ready.mini).toBe(true);
    expect(p.producer('mini').prompt).toContain('« ÉP. 2 · P.13 »');
    expect(p.producer('mini').prompt).toContain('Idée d’affiche : Un cintre géant');
  } finally {
    write.mockRestore();
  }
});

test('une copie interrompue indique le fichier à reprendre et ne laisse pas le montage tourner', async () => {
  const { activity } = await import('../src/lib/feedback.svelte');
  for (const n of [1, 2, 3]) records.set(`media${p.full(`video:${n}`)}`, new Blob(['clip'], { type: 'video/mp4' }));
  await p.refresh();
  const checks = [];
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockImplementation(async () => {
    checks.push(p.progress.montage?.stage);
  });
  const blocked = Promise.withResolvers();
  const out = vi
    .spyOn(p, 'writeOut')
    .mockResolvedValue()
    .mockResolvedValueOnce()
    .mockImplementationOnce(() => blocked.promise);
  try {
    const run = p.exportMontage();
    await vi.waitFor(() => expect(out).toHaveBeenCalledTimes(2));
    expect.soft(checks[1]).toMatch(/Vérification.*2 sur 3/);
    expect.soft(p.progress.montage?.stage).toMatch(/2 sur 8.*02-scene.mp4/);
    expect.soft(p.running).toBe(true);
    expect(p.state.exported).toBeUndefined();
    blocked.reject(new Error('Disque plein'));
    await run;
    expect(p.running).toBe(false);
    expect(p.progress.montage).toBeUndefined();
    expect(p.montageError).toMatch(/02-scene.mp4.*Disque plein/);
    expect(p.state.exported).toBeUndefined();
    expect(out).toHaveBeenCalledTimes(2);
    await p.exportMontage();
    expect(p.state.exported).toBeGreaterThan(0);
    expect(p.montageError).toBe('');
    expect(p.progress.montage).toBeUndefined();
    const log = activity.entries.filter((e) => e.filmId === p.pkg.id).map((e) => e.text);
    expect(log).toContainEqual(expect.stringMatching(/interrompue.*02-scene.mp4.*Disque plein/));
    expect(log).toContainEqual(expect.stringMatching(/4 sur 8.*sous-titres.srt/));
    expect(log).toContainEqual(expect.stringMatching(/8 sur 8.*montage.sh/));
  } finally {
    out.mockRestore();
    validate.mockRestore();
  }
});

// Le modèle pèse environ 2,55 Go : son premier téléchargement attend un clic. Une fois là, demander encore serait une étape pour rien.
test('sans sous-titres, la transcription part seule dès que le modèle est sur l’ordinateur, après sauvegarde de la vidéo', async () => {
  const url = 'https://www.tiktok.com/@studio/video/2';
  const info = { desc: '', author: '', duration: 2 };
  const video = { index: 0, total: 1, blob: new Blob(['clip'], { type: 'video/mp4' }) };
  const frames = vi.spyOn(draft, 'makeFrames').mockResolvedValue();
  const transcribe = vi.spyOn(draft, 'transcribe').mockResolvedValue();
  const lire = vi.spyOn(window.studio.stockage, 'lire').mockResolvedValue({});
  readTikTok.mockResolvedValue({ info, subs: [], video });
  try {
    await draft.fetchTikTok(url);
    expect(transcribe).not.toHaveBeenCalled();
    lire.mockResolvedValue({ transcription: { modele: true } });
    const previous = draft.d.id;
    let saved;
    transcribe.mockImplementation(async () => {
      saved = [draft.busy, draft.d.id, await records.get(`media${draft.vkey()}`).text()];
    });
    await draft.fetchTikTok(url);
    expect(draft.d.id).not.toBe(previous);
    expect(saved).toEqual([false, draft.d.id, 'clip']);
    readTikTok.mockResolvedValue({ info, subs: [{ lang: 'fr', text: 'WEBVTT\n\n00:00.500 --> 00:01.500\nBonjour !' }], video });
    await draft.fetchTikTok(url);
    expect(draft.d.transcript).toBe('Bonjour !');
    expect(records.get(`statedraft:${draft.d.id}`).sourceCues[0].start).toBe(0.5);
    readTikTok.mockResolvedValue({ info, subs: [] });
    await draft.fetchTikTok(url);
    expect(transcribe).toHaveBeenCalledTimes(1);
  } finally {
    frames.mockRestore();
    transcribe.mockRestore();
    lire.mockRestore();
    draft.modelePret = false;
    draft.reset();
  }
});

test('une version que le Studio ne sait pas décoder fait demander la suivante à la liaison, pas la même', async () => {
  const url = 'https://www.tiktok.com/@studio/video/3';
  const info = { desc: 'HEVC', author: '', duration: 2 };
  const clip = (index) => ({ info, subs: [], video: { index, total: 3, blob: new Blob([`v${index}`], { type: 'video/mp4' }) } });
  const frames = vi.spyOn(draft, 'makeFrames').mockRejectedValueOnce(new Error('codec')).mockResolvedValue();
  readTikTok.mockReset().mockResolvedValueOnce(clip(0)).mockResolvedValueOnce(clip(1));
  try {
    await draft.fetchTikTok(url);
    expect(readTikTok.mock.calls.map(([u, attempt]) => [u, attempt])).toEqual([
      [url, 0],
      [url, 1],
    ]);
    expect(await records.get(`media${draft.vkey()}`).text()).toBe('v1');
  } finally {
    frames.mockRestore();
    draft.reset();
  }
});

test('Grok utilise ACP même avec un ancien bot et récupère la demande après réouverture sans nouvelle vidéo', async () => {
  const { grok } = await import('../src/lib/acpMedia');
  for (const j of p.jobs) if (j.kind === 'image') records.set(`media${p.full(j.out)}`, png);
  await p.refresh();
  await p.approveImages();
  p.state.botUrl = 'https://grok.com/c/ancien';
  grok.mockResolvedValue({ ok: false, submitted: true, error: 'coupure' });
  await p.runStep(3);
  expect(grok).toHaveBeenCalledOnce();
  const [{ requestId, files, prompt, duration }] = grok.mock.calls[0];
  expect(files[0].name).toBe('scene-1.png');
  expect(files.length).toBeGreaterThan(1);
  expect(prompt).toContain('RÉPLIQUE 1');
  expect(prompt).toBe(p.pkg.scenes[0].vid);
  expect(duration).toBe(p.pkg.scenes[0].dur);
  await p.open(p.pkg.id);
  expect(p.state.jobs['vid:1'].pendingResult).toBe(true);
  await p.collectOne('vid:1');
  expect(grok.mock.lastCall[0]).toEqual({ cmd: 'collect', requestId });
});

test.each(['run', 'err'])('un ancien envoi Grok (%s) attend un fichier ou un abandon explicite, sans envoi ACP', async (st) => {
  const { grok } = await import('../src/lib/acpMedia');
  grok.mockReset();
  const id = p.pkg.id;
  records.set(`media${p.full('video:1')}`, new Blob(['ancienne vidéo']));
  records.set(`state${id}`, { jobs: { 'vid:2': { st, sent: 123, pendingResult: st === 'err', request: { id: 'ancien', tab: 42 } } } });
  await p.open(id);
  expect(p.ready['video:1']).toBeTruthy();
  expect(p.state.jobs['vid:2']).toMatchObject({ st: 'err', pendingResult: true, err: expect.stringMatching(/à la main/) });
  expect(p.state.jobs['vid:2'].request).toBeUndefined();
  await p.collectOne('vid:2');
  await p.runStep(3);
  expect(grok).not.toHaveBeenCalled();
  await p.keepPrevious('vid:2');
  expect(p.state.jobs['vid:2']).toBeUndefined();
});

test('arrêter Grok ferme le port et conserve la demande en vol sans lancer la scène suivante', async () => {
  const { grok } = await import('../src/lib/acpMedia');
  grok.mockReset();
  for (const j of p.jobs) if (j.kind === 'image') records.set(`media${p.full(j.out)}`, png);
  await p.refresh();
  await p.approveImages();
  grok.mockImplementationOnce(async (_, signal) => {
    await p.stopAll();
    return { ok: false, submitted: true, error: signal.aborted ? 'arrêt' : 'en cours' };
  });
  await p.runStep(3);
  expect(grok).toHaveBeenCalledOnce();
  expect(grok.mock.calls[0][1].aborted).toBe(true);
  expect(p.state.jobs['vid:1']).toMatchObject({ st: 'err', pendingResult: true, request: { id: grok.mock.calls[0][0].requestId } });
});

test('le film créé sans calage reçoit les sous-titres estimés sur les voix, et une vidéo illisible ne bloque pas le montage', async () => {
  const speech = await import('../src/lib/speech');
  const pcm = new Float32Array(16000 * 6).fill(0.1, 16000 * 2, 16000 * 3);
  const lu = vi.spyOn(speech, 'decodeMono').mockResolvedValueOnce(pcm).mockRejectedValue(new Error('Son illisible'));
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockRejectedValue(new Error('Vidéo illisible'));
  const lancer = vi.fn();
  const pont = globalThis.studio;
  globalThis.studio = { ...pont, montage: { lancer } };
  try {
    for (const n of [1, 2, 3]) {
      p.ready['video:' + n] = true;
      p.urls['video:' + n] = 'blob:voix-' + n;
      records.set('media' + p.full('video:' + n), new Blob(['clip']));
    }
    await p.creerFilm();
    expect(lancer.mock.calls[0][0].srt).toContain('00:00:01,920 --> 00:00:03,180');
    expect(lancer.mock.calls[0][0].srt).toContain('00:00:06,200 --> 00:00:11,800');
    // Le film affiche les mêmes répliques mot par mot, à partir de la même voix.
    expect(lancer.mock.calls[0][0].ass).toMatch(/Dialogue: 0,0:00:01\.92,/);
    // Une seule lecture par prise : recréer le MP4 ne redécode rien.
    const lectures = lu.mock.calls.length;
    await p.creerFilm();
    expect(lu).toHaveBeenCalledTimes(lectures);
    // Une scène déplacée l’est seule.
    p.state.mixAt = 5;
    p.state.exported = 1;
    expect(await p.setPosition(2, 120)).toBe(true);
    const marges = async () => {
      await p.creerFilm();
      const lignes = lancer.mock.calls.at(-1)[0].ass.matchAll(/,Mots,,0,0,(\d+),,/g);
      return new Set([...lignes].map((m) => m[1]));
    };
    expect(await marges()).toEqual(new Set(['0', String(Math.round((120 * 1280) / 288))]));
    // Les fichiers déjà exportés ne correspondent plus, mais ce réglage d’une scène ne devient pas le style des prochains films.
    expect(records.get(`state${p.pkg.id}`)).not.toHaveProperty('exported');
    expect(records.get(`state${p.pkg.id}`)).toMatchObject({ mixAt: 5, mix: { positions: { 2: 120 } } });
    await p.setPosition(2);
    expect(await marges()).toEqual(new Set(['0']));
    // Une durée illisible n'est pas inventée dans le film.
    expect(p.state.clipSeconds).toBeUndefined();
  } finally {
    lu.mockRestore();
    validate.mockRestore();
    globalThis.studio = pont;
  }
});

test('un ancien film sans durées mesurées ne décale pas ses sous-titres, et reçoit le même SRT que l’export', async () => {
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue(5);
  const lu = vi.spyOn(await import('../src/lib/speech'), 'decodeMono').mockRejectedValue(new Error('Son illisible'));
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  const enregistre = () => JSON.stringify(records.get('state' + p.pkg.id));
  // Le montage relit l'état au lancement et refuse le film s'il change ensuite.
  const lancer = vi.fn(async () => lancer.etats.push(enregistre()));
  lancer.etats = [];
  const pont = globalThis.studio;
  globalThis.studio = { ...pont, montage: { lancer, gains: async (_projet, scenes) => scenes.map(() => 0) } };
  try {
    for (const n of [1, 2, 3]) records.set('media' + p.full('video:' + n), new Blob(['clip'], { type: 'video/mp4' }));
    await p.refresh();
    // La durée de la scène 2 est déjà connue : la relire ferait attendre à chaque MP4.
    Object.assign(p.state, {
      clipSeconds: { 'video:2': 4 },
      exported: 1,
      exportFolder: 'Films',
      script: { id: 1, relative: 'montage.sh' },
    });
    await p.creerFilm();
    expect(validate).toHaveBeenCalledTimes(2);
    expect(p.state.clipSeconds).toEqual({ 'video:1': 5, 'video:2': 4, 'video:3': 5 });
    expect(lancer.etats[0]).toBe(enregistre());
    expect(JSON.parse(enregistre()).clipSeconds).toEqual(p.state.clipSeconds);
    // Les fichiers déjà exportés restent valables : seule la durée a été apprise.
    expect(p.state).toMatchObject({ exported: 1, exportFolder: 'Films', script: { id: 1 } });
    await p.creerFilm();
    expect(validate).toHaveBeenCalledTimes(2);
    validate.mockImplementation(async (blob) => (blob === records.get('media' + p.full('video:2')) ? 4 : 5));
    await p.exportMontage();
    const srt = await out.mock.calls.find(([name]) => name === 'sous-titres.srt')[1].text();
    expect(srt.replace('\uFEFF', '')).toBe(lancer.mock.calls[0][0].srt);
  } finally {
    validate.mockRestore();
    lu.mockRestore();
    out.mockRestore();
    globalThis.studio = pont;
  }
});

test('le film coupe les blancs alors que l’écoute et les temps saisis restent dans la vidéo reçue', async () => {
  const { buildSrt, repliques, subtitleCues } = await import('../src/lib/parse');
  for (const n of [1, 2, 3]) {
    p.ready['video:' + n] = true;
    p.urls['video:' + n] = 'blob:coupe-' + n;
    p.voix['blob:coupe-' + n] = [{ start: 1.5, end: 4 }];
  }
  p.state.clipSeconds = { 'video:1': 6, 'video:2': 6 };
  p.state.mix = { ...p.mix, couper: false };
  const entier = buildSrt(p.timeline);
  expect(p.timeline[0].dur).toBe(6);
  // La case est cochée par défaut, y compris pour un film réglé avant qu’elle existe.
  delete p.state.mix;
  // Scène 3 : durée inconnue, la fin de la prise l’est aussi. Rien n’est coupé.
  expect(p.timeline.map((s) => s.coupe)).toEqual([{ debut: 40, fin: 131 }, { debut: 40, fin: 131 }, undefined]);
  expect(p.timeline[0].dur).toBeCloseTo(91 / 30);
  // La deuxième scène commence plus tôt : tous ses sous-titres avancent avec elle.
  expect(buildSrt(p.timeline)).not.toBe(entier);
  expect(subtitleCues(p.timeline).find((c) => c.scene === 1).start).toBeCloseTo(91 / 30 + 0.2);
  // Un repère posé après la voix est une demande du créateur : il se saisit en temps de la prise et reste dans le film.
  const lignes = repliques(p.pkg.scenes[0].vid).length;
  const temps = Array.from({ length: lignes }, (_, i) => ({ start: 1 + (4.7 * i) / lignes, end: 1 + (4.7 * (i + 1)) / lignes }));
  await p.setTiming(1, temps);
  expect(p.state.timings['video:1']).toEqual(temps);
  expect(p.prises[0]).toMatchObject({ dur: 6, timing: temps, voix: [{ start: 1.5, end: 4 }] });
  expect(p.timeline[0].coupe).toEqual({ debut: 30, fin: 171 });
  expect(subtitleCues(p.timeline)[0].start).toBeCloseTo(0);
  expect(subtitleCues(p.timeline).findLast((c) => c.scene === 0).end).toBeCloseTo(4.7);
  p.state.timings = {};
  // En action et en émotion, le geste muet précède la réplique : le couper viderait la scène.
  p.pkg.scenes[0].realisation = 'RÉALISATION : ACTION PARLÉE';
  expect(p.timeline[0].dur).toBe(6);
});

test('le film garde la réaction muette qui suit la réplique d’une vidéo Higgsfield', () => {
  // Vrai cas : la dernière image du film, où le héros encaisse la menace, disparaissait avec les blancs.
  p.ready['video:1'] = true;
  p.urls['video:1'] = 'blob:reaction';
  p.voix['blob:reaction'] = [{ start: 1.5, end: 3.8 }];
  p.state.clipSeconds = { 'video:1': 6 };
  const magi = { 1: { texte: 'TIMELINE:\n[0-3.8s] "Ton loyer double."\n[3.8-6s] He looks up, silent.\nSOUND: wind.', source: '' } };
  p.state.magi = magi;
  p.state.moteurs = { 'video:1': 'wan' };
  expect(p.timeline[0].coupe).toEqual({ debut: 40, fin: 180 });
  // Une prise Higgsfield retouchée puis importée n’a plus de moteur connu, mais garde ses gestes.
  p.state.moteurs = {};
  expect(p.timeline[0].coupe).toEqual({ debut: 40, fin: 180 });
  // Grok n’a jamais reçu ce prompt : sa fin sans parole reste un blanc.
  p.state.moteurs = { 'video:1': 'grok' };
  expect(p.timeline[0].coupe).toEqual({ debut: 40, fin: 125 });
});

test('le sous-titre attend le plan parlé du prompt, sauf pour une vidéo qui ne l’a pas suivi', () => {
  p.ready['video:1'] = true;
  p.urls['video:1'] = 'blob:cles';
  const bruit = { start: 0.8, end: 1.1 };
  const parole = { start: 2.5, end: 4.8 };
  p.voix['blob:cles'] = [bruit, parole];
  p.state.clipSeconds = { 'video:1': 6 };
  p.state.magi = { 1: { texte: 'TIMELINE:\n[0-2.2s] She unhooks a key.\n[2.2-6s] "Un seul retard."\nSOUND: keys.', source: '' } };
  p.state.moteurs = { 'video:1': 'wan' };
  expect(p.prises[0].voix).toEqual([parole]);
  // Un montage importé garde le prompt de sa scène mais plus ses instants : s’y fier couperait une réplique.
  for (const moteurs of [{}, { 'video:1': 'grok' }]) {
    p.state.moteurs = moteurs;
    expect(p.prises[0].voix).toEqual([bruit, parole]);
  }
});

test('l’app et les scripts reçoivent les bornes qui ont calé les sous-titres, et rien si la case est décochée', async () => {
  // Des sous-titres calés sur une durée et un film monté sur une autre se décalent dès la deuxième scène.
  const speech = await import('../src/lib/speech');
  const parle = new Float32Array(16000 * 6).fill(0.1, 16000 * 2, 16000 * 4);
  // Scène 2 : silence. Scène 3 : vidéo sans son lisible. Les deux restent entières.
  const lu = vi.spyOn(speech, 'decodeMono');
  lu.mockResolvedValueOnce(parle)
    .mockResolvedValueOnce(new Float32Array(16000 * 6))
    .mockRejectedValue(new Error('Son illisible'));
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue(6);
  const out = vi.spyOn(p, 'writeOut').mockResolvedValue();
  const lancer = vi.fn();
  const pont = globalThis.studio;
  globalThis.studio = { ...pont, montage: { lancer, gains: async () => [0, 0, 0] } };
  const ecrit = (nom) => out.mock.calls.findLast(([n]) => n === nom)[1].text();
  try {
    for (const n of [1, 2, 3]) records.set('media' + p.full('video:' + n), new Blob(['clip'], { type: 'video/mp4' }));
    await p.refresh();
    p.state.clipSeconds = { 'video:1': 6, 'video:2': 6, 'video:3': 6 };
    // Aucune écoute préalable : le rendu attend les voix au lieu de partir avec des prises entières.
    await p.creerFilm();
    const demande = lancer.mock.calls[0][0];
    expect(demande.coupes).toEqual([{ debut: 55, fin: 131 }, undefined, undefined]);
    // 76 images gardées, puis 0,2 s de marge avant la première réplique de la scène 2.
    expect(demande.srt).toContain('00:00:02,733 --> ');
    await p.exportMontage();
    expect(p.montageError).toBe('');
    expect(await ecrit('montage.sh')).toMatch(/bornes=55-131 .*\n.*bornes=entiere .*\n.*bornes=entiere /);
    expect(await ecrit('montage.bat')).toContain('01-scene.mp4 1 0 55-131 ||');
    expect((await ecrit('sous-titres.srt')).replace('\uFEFF', '')).toBe(demande.srt);
    await p.setMix({ ...p.mix, couper: false });
    await p.creerFilm();
    expect(lancer.mock.lastCall[0].coupes).toEqual([undefined, undefined, undefined]);
    expect(lancer.mock.lastCall[0].srt).toContain('00:00:06,200 --> ');
  } finally {
    for (const espion of [lu, validate, out]) espion.mockRestore();
    globalThis.studio = pont;
  }
});

test('la durée du film coupé change une seule fois, quand toutes les voix sont écoutées', async () => {
  const speech = await import('../src/lib/speech');
  const pcm = new Float32Array(16000 * 6).fill(0.1, 16000 * 2, 16000 * 4);
  const lu = vi.spyOn(speech, 'decodeMono');
  p.state.clipSeconds = { 'video:1': 6, 'video:2': 6, 'video:3': 6 };
  const duree = () => p.timeline.reduce((t, s) => t + s.dur, 0);
  const vues = [];
  lu.mockImplementation(async () => {
    vues.push(duree());
    return pcm;
  });
  try {
    for (const n of [1, 2, 3]) {
      p.ready['video:' + n] = true;
      p.urls['video:' + n] = 'blob:ecoute-' + n;
      records.set('media' + p.full('video:' + n), new Blob(['clip']));
    }
    // L’écran et l’export demandent les voix en même temps : une seule lecture par prise, et les deux les attendent.
    await Promise.all([p.preparerSousTitres(), p.preparerSousTitres()]);
    expect(vues).toEqual([18, 18, 18]);
    expect(duree()).toBeLessThan(10);
  } finally {
    lu.mockRestore();
  }
});

test('chaque personnage parle dans la couleur de sa planche, sauf si le créateur en choisit une autre', async () => {
  const couleurs = await import('../src/lib/couleurs');
  const [premier, second] = p.pkg.chars;
  const lues = vi.spyOn(couleurs, 'teintesImage').mockResolvedValueOnce([210]).mockRejectedValue(new Error('Image illisible'));
  try {
    for (const c of [premier, second]) {
      const key = 'char:' + c.name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
      p.ready[key] = true;
      p.urls[key] = 'blob:' + key;
      records.set('media' + p.full(key), new Blob(['planche']));
    }
    await p.preparerSousTitres();
    // Une planche illisible garde une couleur de secours : le film se crée quand même.
    expect(p.couleurs[0].couleur).toBe(couleurs.couleurLisible(210));
    expect(p.couleurs[1].couleur).toMatch(/^#[0-9a-f]{6}$/);
    expect(p.couleurs[1].couleur).not.toBe(p.couleurs[0].couleur);
    const scene = (qui) => [{ ...p.pkg.scenes[0], vid: `RÉPLIQUE 1 — ${qui} : "Bonjour."`, dur: 6 }];
    expect(p.groupes(scene(premier.name))[0].couleur).toBe(p.couleurs[0].couleur);
    expect(p.groupes(scene('VOIX OFF'))[0].couleur).toBe(couleurs.COULEUR_HORS_CHAMP);
    p.state.mix = { ...p.mix, couleurs: { [p.couleurs[0].cle]: '#123456' } };
    expect(p.groupes(scene(premier.name))[0].couleur).toBe('#123456');
  } finally {
    lues.mockRestore();
  }
});

test('la couleur choisie à la main passe avant le contraste automatique, et la retirer y revient', async () => {
  // Fixture : jaune et orange, corail et rouge. Les couleurs de l'IA suffisent, avant même la première planche
  await p.importText(fixture('couleurs'));
  const { NUANCES } = await import('../src/lib/couleurs');
  const auto = p.couleurs.map((c) => c.couleur);
  expect(auto).toEqual([...NUANCES.homme.slice(0, 2), ...NUANCES.femme.slice(0, 2)]);
  const scene = [{ ...p.pkg.scenes[0], dur: 6 }];
  expect([...new Set(p.groupes(scene).map((g) => g.couleur))]).toEqual(NUANCES.homme.slice(0, 2));
  // « Tes couleurs » : même trop proches, elles sont gardées telles quelles
  const manuelles = { TINO: '#e8c55a', 'MONSIEUR BRANDO': '#e08c35' };
  expect(p.couleursAvec({ ...p.mix, couleurs: manuelles }).map((c) => c.couleur)).toEqual([...Object.values(manuelles), ...auto.slice(2)]);
  expect(p.couleursAvec({ ...p.mix, couleurs: undefined }).map((c) => c.couleur)).toEqual(auto);
});

test('retrouver une vidéo écartée et son calage après fermeture sans perdre la prise actuelle', async () => {
  const validate = vi.spyOn(await import('../src/lib/media'), 'validateMedia').mockResolvedValue(6);
  const output = vi.spyOn(p, 'saveFile').mockResolvedValue();
  try {
    await p.replaceMedia('video:1', new Blob(['A']));
    await p.setTiming(1, [{ start: 1, end: 3 }]);
    await p.replaceMedia('video:1', new Blob(['B']));
    await p.open(p.pkg.id);
    expect(p.timeline[0].timing).toBeUndefined();
    const [a] = p.takesFor('video:1');
    expect(await p.chooseTake('video:2', a)).toBeFalsy();
    expect(await p.chooseTake('video:1', a)).toBeTruthy();
    expect(await p.media('video:1').then((b) => b.text())).toBe('A');
    expect(p.timeline[0].timing).toEqual([{ start: 1, end: 3 }]);
    const [b] = p.takesFor('video:1');
    expect(await p.media(b).then((file) => file.text())).toBe('B');
    await p.deleteTake(b);
    expect(await p.media(b)).toBeUndefined();
    expect(p.takesFor('video:1')).toEqual([]);
    expect(p.ready['video:1']).toBe(true);
  } finally {
    output.mockRestore();
    validate.mockRestore();
  }
});
test('changer le décor garde les anciennes images et vidéos à part du montage', async () => {
  await p.replaceMedia('scene:1', png);
  records.set(`media${p.full('video:1')}`, new Blob(['vidéo']));
  await p.refresh();
  await p.replaceMedia('scene:1', new Blob(['autre'], { type: 'image/png' }));
  expect(p.ready['video:1']).toBe(false);
  for (const key of ['scene:1', 'video:1']) expect(p.takesFor(key)).toHaveLength(1);
  expect(await p.chooseTake('scene:1', p.takesFor('scene:1')[0])).toBe(true);
  expect(await p.media('scene:1').then((file) => file.text())).toBe('img');
});

test('une planche ou une miniature remplacée se retrouve dans les prises, même après sauvegarde et restauration', async () => {
  const { unpackFilm } = await import('../src/lib/backup');
  const image = (nom) => new Blob([nom], { type: 'image/png' });
  const texte = async (cle) => (await p.media(cle)).text();
  await p.replaceMedia('char:INES', image('Inès A'));
  await p.replaceMedia('mini', image('miniature A'));
  await p.replaceMedia('mini', image('miniature B'));
  await p.replaceMedia('char:INES', image('Inès B'));
  expect(p.takesFor('char:INES')).toHaveLength(1);
  const write = vi.spyOn(p, 'writeOut').mockResolvedValue();
  try {
    await p.backup();
    const { html, files } = await unpackFilm(write.mock.calls[0][1]);
    await p.importText(html, 'sauvegarde', undefined, files);
  } finally {
    write.mockRestore();
  }
  // Sans archive, l’ancienne planche était écrasée alors que l’app promettait de la garder.
  expect(await p.chooseTake('char:INES', p.takesFor('char:INES')[0])).toBe(true);
  expect(await texte('char:INES')).toBe('Inès A');
  expect(await Promise.all(p.takesFor('mini').map(texte))).toContain('miniature A');
});

test('un fichier qui retirerait des vidéos du film attend l’accord, un simple ajout passe tout de suite', async () => {
  const job = p.producer('scene:1');
  await p.proposerFichier(job, png);
  expect(p.ready['scene:1']).toBe(true);
  expect(p.aRemplacer).toBeUndefined();
  records.set(`media${p.full('video:1')}`, new Blob(['vidéo']));
  await p.refresh();
  await p.proposerFichier(job, new Blob(['autre'], { type: 'image/png' }));
  expect(p.aRemplacer.taches).toEqual([job]);
  expect(p.ready['video:1']).toBe(true);
  expect(await p.media('scene:1').then((file) => file.text())).toBe('img');
  p.aRemplacer = undefined;
});

test('copier des planches qui retireraient des images du film attend aussi l’accord', async () => {
  const id = p.pkg.id;
  await p.replaceMedia('char:MAELLE', png);
  await p.importText(film.replace('La Robe Volée', 'Film B'));
  await p.replaceMedia('scene:1', png);
  await p.copySheets(id);
  expect(p.ready['scene:1']).toBe(true);
  expect(p.ready['char:MAELLE']).toBe(false);
  expect(p.aRemplacer.taches.map((j) => j.out)).toEqual(['char:MAELLE']);
  await p.aRemplacer.lancer();
  expect(p.ready['char:MAELLE']).toBe(true);
  expect(p.ready['scene:1']).toBe(false);
  p.aRemplacer = undefined;
});

test('reprendre une ancienne image générée ne la présente pas comme ajoutée à la main', async () => {
  const image = (texte) => ({ ok: true, results: [{ blob: new Blob([texte], { type: 'image/png' }) }] });
  codex.mockReset().mockResolvedValueOnce(image('A')).mockResolvedValueOnce(image('B'));
  await p.runOne('char:MAELLE');
  await p.runOne('char:MAELLE');
  expect(await p.chooseTake('char:MAELLE', p.takesFor('char:MAELLE')[0])).toBe(true);
  expect(p.state.jobs['char:MAELLE'].manual).toBe(false);
});

test('une relecture ratée en fin de production rend la main, et la prochaine action relit avant d’enregistrer', async () => {
  const { get } = await import('../src/lib/db');
  const projet = p.pkg.id;
  const old = window.studio.travaux;
  let notify;
  window.studio.travaux = {
    ecouter: (fn) => {
      notify = fn;
      return () => {};
    },
    liste: async () => [],
  };
  const stop = p.suivre();
  try {
    notify({ projet, etat: 'actif' });
    expect(p.running).toBe(true);
    // Écrit par la production pendant que la fenêtre garde l’ancien état.
    records.set(`state${projet}`, { ...records.get(`state${projet}`), bilan: { demandes: [], image: 3 } });
    const lire = get.getMockImplementation();
    get.mockImplementation(async (magasin, cle) => {
      if (magasin === 'pkgs') throw new Error('disque occupé');
      return lire(magasin, cle);
    });
    notify({ projet, etat: 'termine', message: 'Production terminée.' });
    await vi.waitFor(() => expect(p.occupied).toBe(false));
    expect(p.running).toBe(false);
    // Tant que la lecture échoue, rien n’écrase l’état du disque.
    expect(await p.replaceMedia('char:MAELLE', png)).toBeUndefined();
    expect(p.operationError).toContain('disque occupé');
    expect(records.get(`state${projet}`).bilan.image).toBe(3);
    get.mockImplementation(lire);
    expect(await p.replaceMedia('char:MAELLE', png)).toBe(true);
    expect(records.get(`state${projet}`).bilan.image).toBe(3);
  } finally {
    stop();
    window.studio.travaux = old;
  }
});

test('une demande attend huit minutes par défaut, puis plus longtemps si ce film a déjà reçu une image lente', async () => {
  const ask = vi.spyOn(p, 'requestMedia').mockResolvedValue({ ok: false, submitted: false, error: 'Hors ligne' });
  try {
    await p.runOne('char:MAELLE');
    expect(ask.mock.calls[0][1].timeout).toBe(8 * 60000);
    p.ready['char:INES'] = true;
    p.state.bilan = { demandes: [{ sortie: 'char:INES', reprise: false, ms: 5 * 60000 }] };
    await p.runOne('char:MAELLE');
    expect(ask.mock.calls[1][1].timeout).toBe(15 * 60000);
  } finally {
    ask.mockRestore();
  }
});

test('corriger une réplique avant la vidéo met à jour la demande et les sous-titres sans lancer de génération', async () => {
  const { buildSrt } = await import('../src/lib/parse');
  const id = p.pkg.id;
  const before = p.pkg.scenes[1].vid;
  const text = 'Non, <personne> & moi !';
  expect(await p.editDialogue(2, before, [text])).toBe(true);
  expect(p.producer('video:2').prompt).toContain(text);
  await p.open(null);
  await p.open(id);
  expect(buildSrt(p.timeline)).toContain(text);
  expect(p.pkg.scenes[0].vid).toContain('question choquée');
  expect(await p.editDialogue(2, before, ['Écrasement'])).toBeFalsy();
  expect(codex).not.toHaveBeenCalled();
});
test('la correction ne peut pas désynchroniser une prise ou une vidéo en attente', async () => {
  const before = p.pkg.scenes[1].vid;
  p.state.jobs['vid:2'] = { st: 'err', pendingResult: true };
  expect(await p.editDialogue(2, before, ['Trop tard'])).toBeFalsy();
  p.state.jobs = {};
  p.ready['video:2'] = true;
  expect(await p.editDialogue(2, before, ['Trop tard'])).toBeFalsy();
  expect(p.producer('video:2').prompt).toBe(before);
});

test('sans média, la copie ne demande pas de dossier et ne confirme aucune écriture', async () => {
  const { toastState } = await import('../src/lib/feedback.svelte');
  const folder = vi.spyOn(p, 'dirReady').mockResolvedValue();
  try {
    await p.saveAll();
    expect(folder).not.toHaveBeenCalled();
    expect(toastState.text).toContain('Aucun média à copier');
  } finally {
    folder.mockRestore();
  }
});

test('une réception dans l’atelier actualise le film pendant le lot sans le débloquer', async () => {
  const projet = p.pkg.id;
  const job = p.jobs[0];
  const old = window.studio.travaux;
  let notify;
  window.studio.travaux = {
    ecouter: (fn) => {
      notify = fn;
      return () => {};
    },
    liste: async () => [],
  };
  const stop = p.suivre();
  try {
    records.set('media' + p.full(job.out), new Blob(['image']));
    records.set('state' + projet, { jobs: { [job.id]: { st: 'done' } } });
    notify({ projet, etat: 'actif', progres: { recu: job.id } });
    await vi.waitFor(() => expect(p.ready[job.out]).toBe(true));
    expect(p.urls[job.out]).toBeTruthy();
    expect(p.running).toBe(true);
    expect(p.st(job).st).toBe('done');
  } finally {
    stop();
    delete p.travaux[projet];
    p.running = false;
    window.studio.travaux = old;
  }
});

// L’app relit le film à l’arrivée de l’image, puis à la fin de la production. L’utilisateur n’a rien lancé :
// lui refuser son réglage à ce moment-là l’obligeait à recommencer sans comprendre pourquoi.
// Les relectures passent par le vrai suivi de production : l’image reçue, puis la fin.
async function pendantRelecture(essai) {
  const projet = p.pkg.id;
  const old = window.studio.travaux;
  let notify;
  window.studio.travaux = {
    ecouter: (fn) => {
      notify = fn;
      return () => {};
    },
    liste: async () => [],
  };
  const stop = p.suivre();
  try {
    notify({ projet, etat: 'termine', message: 'Image reçue' });
    notify({ projet, etat: 'termine', message: 'Production terminée.' });
    expect(p.occupied).toBe(true);
    await essai(projet);
    // Une relecture encore en route ne doit pas remettre l’ancien réglage.
    await vi.waitFor(() => expect(p.occupied).toBe(false));
  } finally {
    stop();
    window.studio.travaux = old;
  }
}

test('un réglage de miniature ou de sous-titres fait pendant les relectures qui suivent une génération est gardé', async () => {
  const options = { title: 'Où est ma robe ?', part: '', moment: 'Inès en larmes', refs: ['char:INES'] };
  await pendantRelecture(async () => expect(await p.setThumbnail(options)).toBe(true));
  expect(p.thumbnail.title).toBe(options.title);
  await pendantRelecture(async () => expect(await p.setMix({ ...p.mix, outline: 1 })).toBe(true));
  const { thumbnail, mix } = records.get('state' + p.pkg.id);
  expect(thumbnail.title).toBe(options.title);
  expect(mix.outline).toBe(1);
});

// Mettre en file derrière une action de l’utilisateur ferait partir deux fois la même génération.
test('un double clic pendant une relecture ne lance l’action qu’une fois', async () => {
  let faites = 0;
  const action = async () => {
    faites++;
    await new Promise((ok) => setTimeout(ok));
    return true;
  };
  await pendantRelecture(async () => {
    expect(await Promise.all([p.exclusive(action), p.exclusive(action)])).toEqual([true, undefined]);
  });
  expect(faites).toBe(1);
});

test('une action en attente ne s’applique jamais à un autre film ouvert entre-temps', async () => {
  const { pkg } = p;
  const options = { title: 'Où est ma robe ?', part: '', moment: 'Inès en larmes', refs: ['char:INES'] };
  const changer = () => {
    p.pkg = pkg;
    p.relecture = Promise.resolve().then(() => {
      p.pkg = { ...pkg, id: 'autre' };
      p.relecture = undefined;
    });
  };
  try {
    changer();
    expect(await p.setThumbnail(options)).toBeFalsy();
    changer();
    expect(await p.setMix(p.mix)).toBeFalsy();
    expect(records.has('stateautre')).toBe(false);
  } finally {
    p.pkg = pkg;
  }
});

test('une figure muette conserve sa durée au montage sans solliciter de voix ni décaler la réplique suivante', async () => {
  const { buildSrt, packageComplete } = await import('../src/lib/parse');
  const { dialogueCheck } = await import('../src/lib/dialogueCheck');
  await p.importText(fixture('realisation'));
  expect(packageComplete(p.pkg)).toBe(true);
  expect(buildSrt(p.pkg.scenes)).toContain('2\n00:00:16,200');
  expect(p.pkg.scenes.map((s) => dialogueCheck(s).issues)).toEqual([[], [], []]);
  const { storyboard } = await import('../src/lib/storyboard');
  expect(storyboard(p.pkg.scenes).plans[1].jeu).toBe('Action · Sans voix');
  for (const scene of p.pkg.scenes) {
    const job = p.producer(`video:${scene.n}`);
    expect(p.messageFor(job, ['départ', 'planche', 'raccord'])).toBe(scene.vid);
  }
  expect(p.pkg.scenes[1].vid).toContain('Full-length vertical tracking shot');
});

test('réutiliser une écoute validée évite un second passage Whisper malgré le nom mal reconnu', async () => {
  const speech = await import('../src/lib/speech');
  const hear = vi.spyOn(speech, 'recognize');
  const key = 'video:3';
  p.ready[key] = true;
  p.urls[key] = 'blob:prise-validee';
  const levels = Array.from({ length: 300 }, (_, i) => (i < 50 || (i > 120 && i < 210) ? 0.2 : 0));
  const { repliques } = await import('../src/lib/parse');
  const expected = repliques(p.timeline.find((s) => s.n === 3).vid).join(' ');
  p.dialogues.results = { [p.urls[key]]: { accepted: true, expected, speech: { text: 'erreur de dictée', levels } } };
  try {
    await p.setTiming(3, { signal: new AbortController().signal, progress: () => {} });
    expect(hear).not.toHaveBeenCalled();
    expect(p.state.timings[key]).toHaveLength(2);
    expect(p.state.timings[key][1].start).toBeCloseTo(2.34);
  } finally {
    hear.mockRestore();
    p.dialogues.results = {};
    delete p.urls[key];
  }
});

test('caler une scène dont Whisper a tout compris suit le son mesuré, pas ses repères arrondis', async () => {
  // Le clic rendait 0 et 3 s à chaque essai : mieux Whisper reconnaissait le texte, moins le calage était juste.
  const key = 'video:3';
  p.ready[key] = true;
  p.urls[key] = 'blob:prise-reconnue';
  const { repliques } = await import('../src/lib/parse');
  const texte = repliques(p.timeline.find((s) => s.n === 3).vid).join(' ');
  const speech = {
    text: texte,
    chunks: ["C'était toi.", 'Depuis le début.'].map((text, i) => ({ text, timestamp: [i * 3, i * 3 + 3] })),
    levels: Array.from({ length: 300 }, (_, i) => ((i >= 50 && i < 130) || (i >= 190 && i < 270) ? 0.2 : 0)),
  };
  p.dialogues.results = { [p.urls[key]]: { expected: texte, speech } };
  try {
    expect(await p.setTiming(3, { signal: new AbortController().signal, progress: () => {} })).toMatch(/^Temps enregistrés/);
    expect(p.state.timings[key].map((t) => +t.start.toFixed(2))).toEqual([0.92, 3.72]);
  } finally {
    p.dialogues.results = {};
    delete p.urls[key];
  }
});

test('caler une scène dont Whisper a mal compris des mots place quand même le texte, et demande une réécoute', async () => {
  // Sans texte exact, le clic répondait « Repères de voix insuffisants » alors que les phrases se retrouvaient dans l'écoute.
  const key = 'video:3';
  p.ready[key] = true;
  p.urls[key] = 'blob:prise-mal-comprise';
  const { repliques } = await import('../src/lib/parse');
  const speech = {
    text: "C'était toit, de puit le débu.",
    chunks: ["C'était toit,", 'de puit le débu.'].map((text, i) => ({ text, timestamp: [i * 3, i * 3 + 3] })),
    levels: Array.from({ length: 300 }, (_, i) => ((i >= 50 && i < 130) || (i >= 190 && i < 270) ? 0.2 : 0)),
  };
  p.dialogues.results = { [p.urls[key]]: { expected: repliques(p.timeline.find((s) => s.n === 3).vid).join(' '), speech } };
  try {
    expect(await p.setTiming(3, { signal: new AbortController().signal, progress: () => {} })).toMatch(/^Calage approché/);
    expect(p.state.timings[key].map((t) => +t.start.toFixed(2))).toEqual([0.92, 3.72]);
  } finally {
    p.dialogues.results = {};
    delete p.urls[key];
  }
});

test('un objet hors champ conserve son dernier état sans révéler la fin dans l’image de départ', async () => {
  const { raccords } = await import('../src/lib/continuity');
  expect(raccords(p.pkg.scenes)).toEqual([]);
  await p.importText(fixture('realisation'));
  const suivi = raccords(p.pkg.scenes);
  expect(suivi).toHaveLength(3);
  expect(suivi[1].avant).toEqual({ n: 1, fin: 'dans le sac' });
  expect(suivi[2].avant).toBeUndefined();
  const image = p.messageFor(p.producer('scene:3'), ['Lina']);
  expect(image).toContain('dans le sac');
  expect(image).not.toMatch(/déplié/);
  expect(p.messageFor(p.producer('video:3'), [])).toBe(p.pkg.scenes[2].vid);
  expect(p.messageFor(p.producer('video:2'), [])).not.toContain('billet');
});

test('corriger une image prépare seulement sa prochaine prise et résiste à la réouverture', async () => {
  await p.replaceMedia('char:MAELLE', png);
  await p.replaceMedia('scene:1', png);
  const j = p.producer('scene:1');
  const before = j.prompt;
  const url = p.urls[j.out];
  const old = window.studio.liaison;
  const demander = vi.fn((_, cb) => {
    cb({ message: { part: 'Conserve le gilet noir.' } });
    cb({ message: { done: true } });
    return () => {};
  });
  window.studio.liaison = { demander };
  try {
    const texte = await p.conseiller(j, 'Tenue', 'Gilet', new AbortController().signal);
    expect(JSON.parse(demander.mock.calls[0][0].text.split('\n').at(-1)).action).toBeUndefined();
    expect(demander.mock.calls[0][0].images).toHaveLength(2);
    expect(j.prompt).toBe(before);
    expect(await p.appliquerCorrection(j, before, 'autre prise', texte)).toBe(false);
    expect(await p.appliquerCorrection(j, before, url, texte)).toBe(true);
    expect(p.urls[j.out]).toBe(url);
    expect(codex).not.toHaveBeenCalled();
    await p.open(p.pkg.id);
    expect(p.producer('scene:1').prompt).toContain(texte);
    expect(p.producer('scene:2').prompt).not.toContain(texte);
  } finally {
    window.studio.liaison = old;
  }
});

// Un visage raté sur une planche se recopie dans toutes les scènes : le créateur doit pouvoir le dire avant de lancer les images.
test('corriger une planche avec ses mots prépare sa prochaine version, sans toucher aux autres personnages', async () => {
  await p.importText(fixture('realisation'));
  await p.replaceMedia('char:LINA', png);
  const j = p.producer('char:LINA');
  const before = j.prompt;
  const url = p.urls[j.out];
  const autres = () => p.jobs.filter((x) => x !== p.producer('char:LINA')).map((x) => x.prompt);
  const avant = autres();
  const old = window.studio.liaison;
  const demander = vi.fn((_, cb) => {
    cb({ message: { part: 'Rides douces et visibles, comme à 75 ans.' } });
    cb({ message: { done: true } });
    return () => {};
  });
  window.studio.liaison = { demander };
  try {
    const texte = await p.conseiller(j, 'Visage', 'Elle doit paraître 75 ans.', new AbortController().signal);
    const demande = demander.mock.calls[0][0];
    // La planche n’a pas de référence : seule l’image à corriger part.
    expect(demande.images).toHaveLength(1);
    expect(demande.text).toContain('planche de référence');
    expect(await p.appliquerCorrection(j, before, url, texte)).toBe(true);
    expect(p.urls[j.out]).toBe(url);
    expect(codex).not.toHaveBeenCalled();
    await p.open(p.pkg.id);
    expect(p.producer('char:LINA').prompt).toBe(`${before}\n\nCorrection ciblée : ${texte}`);
    expect(autres()).toEqual(avant);
  } finally {
    window.studio.liaison = old;
  }
});

test('une correction vidéo ne peut ni inventer des sous-titres ni effacer le mode muet', async () => {
  const { corrigerPrompt } = await import('../src/lib/correction');
  const { direction } = await import('../src/lib/parse');
  const before = 'RÉALISATION : ACTION MUETTE\nSaut.';
  expect(corrigerPrompt(before, 'RÉPLIQUE 1 — PAUL : "Non"')).toBeUndefined();
  expect(corrigerPrompt(before, 'RÉALISATION : DIALOGUE')).toBeUndefined();
  const after = corrigerPrompt(corrigerPrompt(before, 'Plan serré.'), 'Plan large.');
  expect(direction(after).silent).toBe(true);
  expect(after).not.toContain('serré');
});

test('une correction de mouvement ne transmet que des images et conserve les paroles du montage', async () => {
  await p.importText(
    film.replace('Attache : Maëlle', 'Attache : Maëlle\nRaccord principal : cintre | sur le portant | dans la main de Maëlle'),
  );
  const { buildSrt } = await import('../src/lib/parse');
  const frames = await import('../src/lib/frames');
  const frame = vi.spyOn(frames, 'continuityFrame').mockResolvedValue('data:image/jpeg;base64,QQ==');
  const old = window.studio.liaison;
  const demander = vi.fn((_, cb) => {
    cb({ message: { part: 'Conserve les pieds dans le cadre.' } });
    cb({ message: { done: true } });
    return () => {};
  });
  window.studio.liaison = { demander };
  try {
    await p.replaceMedia('char:MAELLE', png);
    await p.replaceMedia('scene:1', png);
    records.set('media' + p.full('video:1'), new Blob(['clip'], { type: 'video/mp4' }));
    await p.refresh();
    const j = p.producer('video:1');
    const before = buildSrt(p.pkg.scenes);
    const ajout = await p.conseiller(j, 'Posture', '', new AbortController().signal);
    expect(frame.mock.calls.map((c) => c[1])).toEqual([0.1, 0.5, 0.9]);
    const demande = demander.mock.calls[0][0];
    expect(JSON.parse(demande.text.split('\n').at(-1)).action).toEqual({
      nom: 'cintre',
      debut: 'sur le portant',
      fin: 'dans la main de Maëlle',
    });
    expect(demande.images.length).toBeGreaterThan(3);
    expect(demande.images.every((data) => data.startsWith('data:image/'))).toBe(true);
    expect(await p.appliquerCorrection(j, j.prompt, p.urls[j.out], ajout)).toBe(true);
    expect(buildSrt(p.pkg.scenes)).toBe(before);
    expect(p.messageFor(j, [])).toContain(ajout);
  } finally {
    window.studio.liaison = old;
    frame.mockRestore();
  }
});

test('le choix de caméra et les fiches guident la rédaction sans imposer un deuxième mouvement à Grok', async () => {
  for (const camera of ['Dynamique', 'Cinéma', 'Stable']) {
    await p.importText(fixture('realisation').replace('Caméra : Dynamique', `Caméra : ${camera}`));
    for (const key of ['char:LINA', 'scene:2']) {
      const image = p.messageFor(p.producer(key), []);
      expect(image).toContain('Prune à peau violette');
      expect(image).not.toContain('québécois');
    }
    const job = p.producer('video:2');
    expect(p.messageFor(job, [])).toBe(job.prompt);
    expect(job.prompt).not.toContain('québécois');
  }
});

test('les bruitages déjà réglés dans un film enregistré partent avec leur scène et laissent intacts voix et sous-titres', async () => {
  const { buildSrt } = await import('../src/lib/parse');
  const id = p.pkg.id;
  const srt = buildSrt(p.timeline);
  const before = p.pkg.scenes[1].vid;
  // Un ancien ClipClap laissait régler le son à la main : ce texte est déjà dans le scénario enregistré.
  const after = `SON : Salle vide | Clé sur le sol | Après le choc\n${before}`;
  const { remplacerPrompt } = await import('../src/lib/dialogueEdit');
  const stored = records.get('pkgs' + id);
  records.set('pkgs' + id, { ...stored, html: remplacerPrompt(stored.html, 2, 'vid', before, after).html });
  await p.open(null);
  await p.open(id);
  expect(buildSrt(p.timeline)).toBe(srt);
  expect(p.messageFor(p.producer('video:2'), [])).toContain('Clé sur le sol');
  expect(p.messageFor(p.producer('video:1'), [])).not.toContain('Clé sur le sol');
  expect(codex).not.toHaveBeenCalled();
});

test('le bilan du film compte les envois et les relances, jamais le refus avant envoi ni la récupération', async () => {
  const filmId = p.pkg.id;
  const job = 'char:MAELLE';
  codex.mockResolvedValueOnce({ ok: false, submitted: false, error: 'Hors ligne' });
  await p.runOne(job);
  expect(p.state.bilan?.demandes ?? []).toHaveLength(0);
  codex.mockResolvedValueOnce({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (8 min)', code: 'delai' });
  await p.runOne(job);
  codex.mockResolvedValue({ ok: true, results: [{ url: 'data:image/png;base64,QQ==' }] });
  await p.collectOne(job);
  expect(p.state.bilan.demandes).toHaveLength(1);
  await p.runOne(job);
  await p.importText(film);
  expect(p.state.bilan).toBeUndefined();
  await p.open(filmId);
  expect(p.state.bilan.demandes.map((d) => d.reprise)).toEqual([false, true]);
  expect(p.state.bilan.demandes.every((d) => d.ms >= 0)).toBe(true);
});
test('les références ajoutées à la main ne coûtent rien quand seul Grok est sollicité', async () => {
  for (const j of p.jobs) if (j.kind === 'image') await p.replaceMedia(j.out, png);
  await p.approveImages();
  const ask = vi
    .spyOn(p, 'requestMedia')
    .mockResolvedValue({ ok: false, submitted: true, error: 'Délai dépassé sans résultat (8 min)', code: 'delai' });
  try {
    await p.runOne('vid:1');
    expect(p.state.bilan.demandes).toEqual([{ sortie: 'video:1', reprise: false, ms: expect.any(Number) }]);
  } finally {
    ask.mockRestore();
  }
});

describe('un nouveau film reprend les sous-titres du dernier film réglé', () => {
  // Sans cette reprise, un créateur qui garde le même style le refait à chaque film.
  const style = { font: 14, marginV: 100, outline: 1 };
  const cles = (s) => [...records.keys()].filter((k) => k.startsWith(s)).map((k) => k.slice(s.length));
  beforeEach(async () => {
    const { keys } = await import('../src/lib/db');
    keys.mockImplementation(async (s) => cles(s));
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 1000 });
  });
  afterEach(async () => {
    const { keys } = await import('../src/lib/db');
    keys.mockImplementation(async () => []);
    vi.useRealTimers();
  });
  const nouveau = async (...reste) => {
    vi.advanceTimersByTime(1000);
    return p.importText(film, ...reste);
  };

  test('le style est écrit à la création, sans les couleurs, et chaque film garde ensuite le sien', async () => {
    const ancien = p.pkg.id;
    await p.setMix({ ...p.mix, ...style, couleurs: { MAELLE: '#ff0000' } });
    const suivant = await nouveau();
    expect(p.mix).toMatchObject(style);
    // Une couleur choisie pour Maëlle ne doit pas colorer un autre personnage du même nom.
    expect(p.mix.couleurs).toBeUndefined();
    vi.advanceTimersByTime(1000);
    await p.setMix({ ...p.mix, font: 10 });
    await p.open(ancien);
    expect(p.mix).toMatchObject({ ...style, couleurs: { MAELLE: '#ff0000' } });
    // Le dernier choix compte, même fait sur un film plus ancien.
    vi.advanceTimersByTime(1000);
    await p.setMix({ ...p.mix, font: 12 });
    await nouveau();
    expect(p.mix.font).toBe(12);
    await p.open(suivant);
    expect(p.mix.font).toBe(10);
  });

  test('une adaptation, même reçue pendant une production, part aussi du dernier style', async () => {
    await p.setMix({ ...p.mix, ...style });
    p.running = true;
    try {
      const id = await nouveau('claude', { id: 'brouillon' });
      expect(records.get(`state${id}`)).toMatchObject({ jobs: {}, mix: style });
      expect(records.get('statedraft:brouillon').phase).toBe('done');
    } finally {
      p.running = false;
    }
  });

  test('un film réglé avant cette version sert de modèle, une sauvegarde garde ses réglages', async () => {
    const { defaultMix } = await import('../src/lib/mix');
    records.set(`state${p.pkg.id}`, { jobs: {}, mix: { ...defaultMix, font: 13 } });
    await nouveau();
    expect(p.mix.font).toBe(13);
    // Un film sauvegardé sans réglage s'affichait avec le style par défaut : il doit revenir ainsi.
    await nouveau('fichier', undefined, new Map());
    expect(p.mix).toEqual(defaultMix);
    const files = new Map();
    files.mix = { ...defaultMix, font: 11 };
    await nouveau('fichier', undefined, files);
    expect(p.mix.font).toBe(11);
  });

  test('un style illisible ou un film supprimé rend les réglages par défaut sans bloquer la création', async () => {
    const { defaultMix } = await import('../src/lib/mix');
    const source = p.pkg.id;
    records.set(`state${source}`, { jobs: {}, mix: { ...defaultMix, font: 99 } });
    expect(await nouveau()).toBeTruthy();
    expect(p.mix).toEqual(defaultMix);
    records.delete(`state${source}`);
    records.delete(`pkgs${source}`);
    expect(await nouveau()).toBeTruthy();
    expect(p.mix).toEqual(defaultMix);
  });
});

const pngCodex = (limiteImages = 2) => ({ ok: true, limiteImages, results: [{ url: 'data:image/png;base64,QQ==' }] });
// Sans décor repris de la scène 1, la scène 3 part en même temps qu’elle.
const scene3Libre = () => (p.producer('scene:3').refs = ['char:MAELLE', 'char:INES']);
function retenirImages(limite = 2) {
  const attentes = [];
  codex.mockImplementation((cmd, signal, suivi) => {
    const { promise, resolve } = Promise.withResolvers();
    attentes.push({ cmd, signal, resolve });
    suivi('sent', limite);
    return promise;
  });
  return attentes;
}

test('deux planches peuvent finir en ordre inverse sans perdre une image ni sa dépense', async () => {
  const attentes = retenirImages();
  const lot = p.runStep(1, undefined, true);
  await vi.waitFor(() => expect(attentes).toHaveLength(2));
  expect(Object.values(p.progress).map((s) => s.id)).toEqual(['char:MAELLE', 'char:INES']);
  expect(new Set(attentes.map((a) => a.cmd.requestId)).size).toBe(2);
  attentes[1].resolve(pngCodex());
  await vi.waitFor(() => expect(p.ready['char:INES']).toBe(true));
  expect(Object.values(p.progress).map((s) => s.id)).toEqual(['char:MAELLE']);
  attentes[0].resolve(pngCodex());
  await lot;
  expect(p.stepDone(1)).toBe(true);
  expect(p.state.bilan.demandes).toHaveLength(2);
  expect(p.progress).toEqual({});
});

test('à quota faible, même un lot double attend la fin de chaque image', async () => {
  const attentes = retenirImages(1);
  const lot = p.runStep(1, undefined, true);
  await vi.waitFor(() => expect(attentes).toHaveLength(1));
  attentes[0].resolve(pngCodex(1));
  await vi.waitFor(() => expect(attentes).toHaveLength(2));
  expect(p.ready['char:MAELLE']).toBe(true);
  attentes[1].resolve(pngCodex(1));
  await lot;
  expect(p.stepDone(1)).toBe(true);
});

test('une dernière image sur quota épuisé reste acquise, le lot attend l’autre et ne commande rien de plus', async () => {
  codex.mockResolvedValue(pngCodex());
  await p.runStep(1);
  scene3Libre();
  const attentes = retenirImages();
  const lot = p.runStep(2, undefined, true);
  await vi.waitFor(() => expect(attentes).toHaveLength(2));
  expect(Object.values(p.progress).map((s) => s.id)).toEqual(['img:1', 'img:3']);
  attentes[0].resolve(pngCodex(0));
  await vi.waitFor(() => expect(p.ready['scene:1']).toBe(true));
  expect(attentes[1].signal.aborted).toBe(false);
  attentes[1].resolve(pngCodex());
  await lot;
  expect(attentes).toHaveLength(2);
  expect(p.ready['scene:3']).toBe(true);
  expect(p.stepDone(2)).toBe(false);
});

test('les deux scènes dépendantes reçoivent le décor enregistré et un quota devenu faible les espace jusqu’à la fin', async () => {
  codex.mockResolvedValue(pngCodex());
  await p.runStep(1);
  const attentes = retenirImages();
  const lot = p.runStep(2, undefined, true);
  await vi.waitFor(() => expect(attentes).toHaveLength(1));
  attentes[0].resolve(pngCodex(1));
  for (const i of [1, 2]) {
    await vi.waitFor(() => expect(attentes).toHaveLength(i + 1));
    expect(attentes[i].cmd.files.map((f) => f.name)).toContain('scene-1.png');
    attentes[i].resolve(pngCodex());
  }
  await lot;
  expect(p.stepDone(2)).toBe(true);
});

// Le film ne produit pas l’affiche de la série : l’attendre comme une image du lot bloquerait la miniature de chaque suite.
test('deux images à la fois envoient aussi la miniature d’une suite, avec l’affiche de la série', async () => {
  records.set(`state${p.pkg.id}`, { jobs: {}, affiche: 'La robe' });
  records.set(`media${p.pkg.id}:affiche`, png);
  await p.open(p.pkg.id);
  codex.mockResolvedValue(pngCodex());
  await p.runStep(1);
  codex.mockClear();
  await p.runStep(4, undefined, true);
  expect(p.stepDone(4)).toBe(true);
  const mini = codex.mock.calls.map(([cmd]) => cmd).find((cmd) => cmd.prompt.includes('Titre à écrire'));
  expect(mini.files[0].name).toMatch(/^affiche/);
});

test('après un arrêt immédiat les deux planches se récupèrent par leur identifiant, sans troisième génération', async () => {
  const attentes = retenirImages();
  const lot = p.runStep(1, undefined, true);
  await vi.waitFor(() => expect(attentes).toHaveLength(2));
  await p.stopAll();
  for (const a of attentes) {
    expect(a.signal.aborted).toBe(true);
    a.resolve({ ok: false, submitted: true, error: 'arrêt' });
  }
  await lot;
  await p.open(p.pkg.id);
  codex.mockResolvedValue(pngCodex());
  await p.runStep(1, undefined, true);
  expect(codex).toHaveBeenCalledTimes(2);
  for (const id of ['char:MAELLE', 'char:INES']) await p.collectOne(id);
  expect(codex.mock.calls.slice(2).map(([cmd]) => cmd)).toEqual(attentes.map((a) => ({ cmd: 'collect', requestId: a.cmd.requestId })));
  expect(p.stepDone(1)).toBe(true);
  expect(p.state.bilan.demandes).toHaveLength(2);
});

test('un refus avant le second envoi laisse finir la première image sans compter ni relancer le refus', async () => {
  codex.mockResolvedValue(pngCodex());
  await p.runStep(1);
  scene3Libre();
  const premiere = Promise.withResolvers();
  codex
    .mockClear()
    .mockImplementationOnce((_, _signal, suivi) => {
      suivi('sent', 2);
      return premiere.promise;
    })
    .mockResolvedValueOnce({ ok: false, submitted: false, code: 'quota', error: 'Quota faible' });
  const lot = p.runStep(2, undefined, true);
  await vi.waitFor(() => expect(p.state.jobs['img:3']?.st).toBe('err'));
  expect(codex.mock.calls[0][1].aborted).toBe(false);
  premiere.resolve(pngCodex());
  await lot;
  expect(codex).toHaveBeenCalledTimes(2);
  expect(p.ready['scene:1']).toBe(true);
  expect(p.state.bilan.demandes.map((d) => d.sortie)).toEqual(['char:MAELLE', 'char:INES', 'scene:1']);
});
