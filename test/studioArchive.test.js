// @vitest-environment node
import { expect, test } from 'vitest';
import { packStudio, unpackStudio } from '../src/lib/studioArchive';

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
