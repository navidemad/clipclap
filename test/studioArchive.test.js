// @vitest-environment node
import { expect, test } from 'vitest';
import { digest, packStudio, unpackStudio } from '../src/lib/studioArchive';

test('les homonymes, le brouillon et les réglages gardent leurs identifiants, mais pas les onglets du profil source', async () => {
  const film = { title: 'Été', html: '✨', scenes: [1] };
  const draft = { id: 'x', chatUrl: 'https://claude.ai/chat/a', frames: [{ data: 'data:image/jpeg;base64,QQ==' }] };
  const state = { gptUrl: 'https://chatgpt.com/c/abc', jobs: { a: { pendingResult: true, request: { tab: 1 } } }, script: { id: 2 } };
  const rows = [
    ['pkgs', '1', { id: '1', ...film }],
    ['pkgs', '2', { id: '2', ...film }],
    ['state', 'draft:x', draft],
    ['state', '__activity', [{ at: 1, text: 'Créé' }]],
    ['state', '1', state],
  ];
  const local = { settings: { botTemplate: 'Mon texte' }, cal_gpt: { composer: '#prompt' } };
  const copy = await unpackStudio(await packStudio({ rows, local, folder: 'Films' }));
  expect(copy.local).toEqual(local);
  expect(copy.folder).toBe('Films');
  expect(copy.rows.slice(0, 4)).toEqual(rows.slice(0, 4));
  expect(copy.rows[4][2]).toEqual({ gptUrl: state.gptUrl, jobs: { a: { pendingResult: true } } });
  expect(state.jobs.a.request.tab).toBe(1);
});

test('la vérification détecte aussi un octet modifié dans le dernier bloc vidéo sans changement de taille', async () => {
  const video = new File([new Uint8Array(8 * 1024 * 1024), 'fin'], 'Été.mp4', { type: 'video/mp4', lastModified: 42 });
  const data = await packStudio({ rows: [['media', 'draft:x:video', video]], local: {} });
  const restored = (await unpackStudio(data)).rows[0][2];
  expect(restored.size).toBe(video.size);
  expect(restored.type).toBe(video.type);
  expect(restored.name).toBe('Été.mp4');
  expect(restored.lastModified).toBe(42);
  expect(await restored.slice(-3).text()).toBe('fin');
  for (const file of [data.slice(0, -1), new Blob([data.slice(0, -1), '!']), new Blob(['un seul film'])])
    await expect(unpackStudio(file)).rejects.toThrow(/incomplète/);
});

test('une archive même intacte ne peut pas écraser une clé, imposer un dossier ou rediriger le studio', async () => {
  const entry = ['state', 'x', {}];
  for (const rows of [
    [entry, entry],
    [['state', '__outDir', {}]],
    [['state', 'x', { botUrl: 'https://example.com/' }]],
    [['state', '__restoreSettings', {}]],
  ])
    await expect(unpackStudio(await packStudio({ rows, local: {} }))).rejects.toThrow();
  await expect(unpackStudio(await packStudio({ rows: [], local: { unrelated: {} } }))).rejects.toThrow();
});

// Avant ClipClap, les sauvegardes portaient le format « studio-local/1 » : elles doivent encore se restaurer.
async function legacy(copy) {
  const archive = new Uint8Array(await (await packStudio(copy)).arrayBuffer());
  const length = new DataView(archive.buffer).getUint32(32);
  const header = new TextDecoder().decode(archive.slice(36, 36 + length));
  expect(JSON.parse(header).format).toBe('clipclap/1');
  const ancien = new TextEncoder().encode(header.replace('"clipclap/1"', '"studio-local/1"'));
  const taille = new DataView(new ArrayBuffer(4));
  taille.setUint32(0, ancien.byteLength);
  const payload = new Blob([taille, ancien, archive.slice(36 + length)]);
  return new Blob([await digest(payload), payload]);
}

test('une sauvegarde faite avant ClipClap se restaure toujours', async () => {
  const rows = [['pkgs', '1', { id: '1', title: 'Été', html: '✨', scenes: [1] }]];
  const copy = await unpackStudio(await legacy({ rows, local: { settings: { folder: 'Films' } } }));
  expect(copy.rows).toEqual(rows);
  expect(copy.local).toEqual({ settings: { folder: 'Films' } });
});

test('arrêter une vérification ou un export coupe la lecture avant le bloc vidéo suivant', async () => {
  const copy = { rows: [['media', 'draft:x:video', new Blob([new Uint8Array(9 * 1024 * 1024)])]], local: {} };
  const archive = await packStudio(copy);
  for (const [run, data] of [
    [packStudio, copy],
    [unpackStudio, archive],
  ]) {
    const controller = new AbortController();
    const seen = [];
    const stop = (percent) => {
      seen.push(percent);
      controller.abort();
    };
    await expect(run(data, stop, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeLessThan(100);
  }
});

test('les séries suivent la sauvegarde du Studio sans accepter de modèles ambigus', async () => {
  const series = { title: 'La clé', part: '12', episode: '3', badge: 'short', style: 'fire' };
  const restore = async (list) => unpackStudio(await packStudio({ rows: [['state', '__covers', list]], local: {} }));
  expect((await restore([series])).rows[0][2]).toEqual([series]);
  await expect(restore([series, series])).rejects.toThrow();
  await expect(restore([{ ...series, part: '-1' }])).rejects.toThrow();
});

test('la miniature préparée sans film suit la sauvegarde, avec son image', async () => {
  const travail = { cover: { title: 'La clé', part: '4', style: 'fire' }, ambiance: 'Pluie', calques: [] };
  const rows = [
    ['state', '__atelier', travail],
    ['media', '__atelier:fond', new Blob(['fond'], { type: 'image/png' })],
  ];
  const copie = await unpackStudio(await packStudio({ rows, local: {} }));
  expect(copie.rows[0]).toEqual(rows[0]);
  expect(copie.rows[1].slice(0, 2)).toEqual(['media', '__atelier:fond']);
  expect(await copie.rows[1][2].text()).toBe('fond');
});

test('restaurer une suite garde la bible de son brouillon et refuse des champs illisibles', async () => {
  const bible = {
    nom: 'La lettre',
    episode: 2,
    faits: 'Le billet',
    secrets: 'Zoé sait',
    personnages: 'Lina',
    fin: 'Départ',
    questions: 'Qui ?',
    signature: 'Bleu',
  };
  async function copie() {
    return unpackStudio(await packStudio({ rows: [['state', 'draft:x', { id: 'x', idea: 'La suite', bible }]], local: {} }));
  }
  expect((await copie()).rows[0][2].bible).toEqual(bible);
  bible.secrets = {};
  await expect(copie()).rejects.toThrow();
});

test('un brouillon restauré garde ses nouveaux personnages, une forme illisible est refusée', async () => {
  const nouveaux = [{ nom: 'Bruno', role: 'Le patron', type: '' }];
  const copie = async () =>
    unpackStudio(await packStudio({ rows: [['state', 'draft:x', { id: 'x', idea: 'La suite', nouveaux }]], local: {} }));
  expect((await copie()).rows[0][2].nouveaux).toEqual(nouveaux);
  nouveaux[0].role = 3;
  await expect(copie()).rejects.toThrow();
});

test('une archive ne peut pas rendre le formulaire de direction illisible', async () => {
  const regie = { roles: [{ nom: 'Lina', accent: 'Québécois', debit: 'Posé' }] };
  const copie = async () =>
    unpackStudio(await packStudio({ rows: [['state', 'draft:x', { id: 'x', idea: 'Le pari', regie }]], local: {} }));
  expect((await copie()).rows[0][2].regie).toEqual(regie);
  regie.roles[0].accent = {};
  await expect(copie()).rejects.toThrow();
});

test('une sauvegarde garde les pistes du Radar et bloque les doublons qui casseraient la liste du brouillon', async () => {
  const pistesRadar = { actions: ['Montre la bague.'], musique: 'Another Love — Tom Odell' };
  const copie = async () => unpackStudio(await packStudio({ rows: [['state', 'draft:x', { id: 'x', pistesRadar }]], local: {} }));
  expect((await copie()).rows[0][2].pistesRadar).toEqual(pistesRadar);
  pistesRadar.actions.push('Montre la bague.');
  await expect(copie()).rejects.toThrow();
});
test('le bilan reste attaché à son film dans une sauvegarde complète, même sans tarifs', async () => {
  const bilan = { demandes: [{ sortie: 'video:2', ms: 12345, reprise: true }] };
  const rows = [
    ['pkgs', 'a', { id: 'a', title: 'Film', html: 'film' }],
    ['state', 'a', { jobs: {}, bilan }],
  ];
  const copie = () => packStudio({ rows, local: {} }).then(unpackStudio);
  expect((await copie()).rows[1][2].bilan).toEqual(bilan);
  bilan.demandes[0].ms = -1;
  await expect(copie()).rejects.toThrow();
});

test('une sauvegarde complète d’avant la musique TikTok s’ouvre, avec un réglage sans piste intégrée', async () => {
  const { defaultMix } = await import('../src/lib/mix');
  const mix = { ...defaultMix, yellow: true, mots: false, music: 'wav', volume: 40, duck: true, fade: false };
  const rows = [
    ['pkgs', 'a', { id: 'a', title: 'Film', html: 'film' }],
    ['state', 'a', { jobs: {}, mix, musicTitle: 'piste.wav' }],
    // Le fichier du créateur reste dans l’archive : il partira avec le film, pas à la restauration.
    ['media', 'a:music', new Blob(['piste'])],
  ];
  const copie = await packStudio({ rows, local: {} }).then(unpackStudio);
  expect(copie.rows[1][2].mix).toEqual(defaultMix);
  expect(await copie.rows[2][2].text()).toBe('piste');
});

test('une sauvegarde complète garde l’origine des vidéos et refuse un service inconnu', async () => {
  const moteurs = { 'video:1': 'wan', [`take:${crypto.randomUUID()}:video:1`]: 'grok' };
  const copie = (valeur) => packStudio({ rows: [['state', 'a', { jobs: {}, moteurs: valeur }]], local: {} }).then((b) => unpackStudio(b));
  expect((await copie(moteurs)).rows[0][2].moteurs).toEqual(moteurs);
  for (const invalide of [null, ['grok'], { 'video:1': 'autre' }, { 'scene:1': 'wan' }])
    await expect(copie(invalide)).rejects.toThrow(/incomplète/);
});

test('une adaptation restaurée garde son rythme de scènes, pour ne pas redécouper une proposition déjà lue', async () => {
  const copie = async (longues) =>
    unpackStudio(await packStudio({ rows: [['state', 'draft:x', { id: 'x', idea: 'Le pari', cible: 76, longues }]], local: {} }));
  expect((await copie(true)).rows[0][2].longues).toBe(true);
  await expect(copie('oui')).rejects.toThrow();
});

test('un épisode restauré garde le refus des chiffres TikTok, et une valeur inventée est rejetée', async () => {
  const copie = async (sansRetours) =>
    unpackStudio(await packStudio({ rows: [['state', 'draft:x', { id: 'x', idea: 'La suite', sansRetours }]], local: {} }));
  expect((await copie(true)).rows[0][2].sansRetours).toBe(true);
  await expect(copie('oui')).rejects.toThrow();
});
