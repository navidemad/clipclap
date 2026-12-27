import { afterEach, expect, test, vi } from 'vitest';
import { acp } from '../src/lib/acp';

function liaison() {
  const p = { postMessage: vi.fn(), disconnect: vi.fn() };
  vi.spyOn(window.studio.liaison, 'demander').mockImplementation((q, cb) => {
    p.update = (message) => cb({ message });
    p.close = (erreur) => cb({ fin: true, erreur });
    p.postMessage(q);
    return p.disconnect;
  });
  return p;
}
afterEach(() => vi.restoreAllMocks());

test('les fragments reçus ne constituent une réponse qu’après confirmation de la fin', async () => {
  const p = liaison();
  const r = acp('codex-text', { text: 'propose', images: [] });
  expect(p.postMessage).toHaveBeenCalledWith({ agent: 'codex-text', text: 'propose', images: [] });
  p.update({ part: 'dé' });
  p.update({ part: 'but' });
  p.update({ done: true, cut: true });
  expect(await r).toEqual({ data: 'début', cut: true });
  expect(p.disconnect).toHaveBeenCalledTimes(1);
});

test('la coupure d’une grosse image ne publie pas un fichier partiel', async () => {
  const p = liaison();
  const r = acp('codex', { text: 'plan', images: [] });
  p.update({ part: 'abc' });
  p.close();
  await expect(r).rejects.toThrow(/liaison/i);
});
test('arrêter ferme le port et ignore une réponse tardive', async () => {
  const p = liaison(),
    c = new AbortController();
  const r = acp('codex-text', { text: 'scène', images: [] }, { signal: c.signal });
  c.abort();
  p.update({ part: 'texte' });
  p.update({ done: true });
  await expect(r).rejects.toThrow(/Arrêté/);
  expect(p.disconnect).toHaveBeenCalledOnce();
});

test('une miniature envoie toutes les références à Codex dans le même ordre et assemble les fragments', async () => {
  const { codex } = await import('../src/lib/acpMedia');
  const p = liaison();
  const images = ['data:image/png;base64,QQ==', 'data:image/jpeg;base64,Qg=='];
  const progress = vi.fn();
  const r = codex(
    { cmd: 'run', prompt: 'miniature', requestId: 'film', files: images.map((data) => ({ data })), timeout: 5000 },
    new AbortController().signal,
    progress,
  );
  expect(p.postMessage).toHaveBeenCalledWith({ agent: 'codex', id: 'film', text: 'miniature', images });
  p.update({ started: true });
  p.update({ part: 'iVBORw0' });
  p.update({ part: 'KGgo=' });
  expect(progress.mock.calls).toEqual([['sent'], ['receiving']]);
  p.update({ done: true });
  expect(await r).toEqual({ ok: true, results: [{ url: 'data:image/png;base64,iVBORw0KGgo=' }] });
});

test.each([true, false])('une panne ne réserve une récupération que si l’hôte a commencé (%s)', async (started) => {
  const { codex } = await import('../src/lib/acpMedia');
  const p = liaison();
  const r = codex({ cmd: 'run', prompt: 'planche', requestId: 'film', files: [], timeout: 5000 }, new AbortController().signal);
  if (started) p.update({ started: true });
  p.close();
  expect(await r).toMatchObject({ ok: false, submitted: started });
});

test('la récupération native ne contient ni prompt ni images', async () => {
  const { codex } = await import('../src/lib/acpMedia');
  const p = liaison();
  const r = codex({ cmd: 'collect', requestId: 'planche' }, new AbortController().signal);
  expect(p.postMessage).toHaveBeenCalledWith({ agent: 'codex', collect: 'planche' });
  p.update({ error: 'aucune copie' });
  expect(await r).toMatchObject({ ok: false });
});

test.each([
  // Premier lancement : les outils IA se téléchargent encore, l'utilisateur doit juste patienter.
  ['Outils en cours d’installation', /installe ses outils IA et de montage.*Comptes.*Réessaie dans quelques minutes/],
  ['Outils indisponibles', /connexion Internet.*réessaie tout seul/],
  ['Failed to start native messaging host.', /démarrer la liaison.*Redémarre ClipClap/],
  ['Native host has exited.', /interrompue.*Ouvre Comptes/],
  ['Error when communicating with the native messaging host.', /réponse illisible.*Redémarre/],
  ['détail privé dans une erreur inconnue', /Liaison locale indisponible/],
])('la vérification doit orienter vers la bonne réparation sans publier le détail brut de la coquille (%s)', async (message, attendu) => {
  const p = liaison();
  const r = acp('codex-text', { check: true });
  p.close(message);
  await expect(r).rejects.toThrow(attendu);
  await expect(r).rejects.not.toThrow(message);
});

test('le texte provisoire ne valide pas le tour et cesse dès la coupure du port', async () => {
  const p = liaison();
  const part = vi.fn();
  const result = acp('codex-text', { text: 'propose', images: [] }, { part });
  p.update({ started: true });
  p.update({ part: 'Un quai' });
  p.close();
  p.update({ part: ' tardif' });
  await expect(result).rejects.toThrow(/liaison/i);
  expect(part.mock.calls).toEqual([['Un quai']]);
});

test.each([true, undefined])('le studio reconnaît aussi une ancienne liaison et conserve sa réponse entière (flux %s)', async (stream) => {
  const p = liaison();
  const started = vi.fn();
  const result = acp('codex-text', { text: 'propose', images: [] }, { started });
  p.update({ started: true, stream });
  expect(started).toHaveBeenCalledWith(stream === true);
  p.update({ part: 'fin' });
  p.update({ done: true });
  expect(await result).toEqual({ data: 'fin', cut: false });
});

test('un échec d’écriture Codex renvoie vers le compte sans redemander une image', async () => {
  const p = liaison();
  const result = acp('codex-text', { text: 'texte', images: [] });
  p.update({ error: 'Échec de la liaison ACP' });
  await expect(result).rejects.toThrow(/Écriture indisponible.*Comptes/);
  expect(p.postMessage).toHaveBeenCalledOnce();
});

test('un refus des préférences de Codex s’arrête avant tout envoi', async () => {
  const p = liaison();
  const result = acp('codex-write', { check: true, writing: { model: '' } });
  p.update({ error: 'Échec de la liaison ACP' });
  await expect(result).rejects.toThrow(/Écriture indisponible/);
  expect(p.postMessage).toHaveBeenCalledOnce();
});

test('la scène et ses références passent par Grok Build, la reprise ne contient que son identifiant', async () => {
  const { grok } = await import('../src/lib/acpMedia');
  const p = liaison();
  const signal = new AbortController().signal;
  const r = grok(
    { cmd: 'run', requestId: 'clip', prompt: 'La gare', files: [{ data: 'départ' }, { data: 'raccord' }], duration: 6, timeout: 60000 },
    signal,
  );
  expect(p.postMessage).toHaveBeenCalledWith({ agent: 'grok', id: 'clip', text: 'La gare', images: ['départ', 'raccord'], duration: 6 });
  p.update({ started: true });
  p.close();
  expect(await r).toMatchObject({ ok: false, submitted: true });
  const recovery = grok({ cmd: 'collect', requestId: 'clip' }, signal);
  expect(p.postMessage).toHaveBeenLastCalledWith({ agent: 'grok', collect: 'clip' });
  p.update({ part: 'AAAB' });
  p.update({ part: 'AAAA' });
  p.update({ done: true });
  expect(await recovery).toEqual({ ok: true, results: [{ url: 'data:video/mp4;base64,AAABAAAA' }] });
});

test('une liaison Grok qui échoue avant l’envoi demande de connecter Grok Build sans relancer la scène', async () => {
  const p = liaison();
  const result = acp('grok', { check: true });
  p.update({ error: 'Échec de la liaison ACP' });
  await expect(result).rejects.toThrow(/Connecte Grok Build dans Comptes/);
  expect(p.postMessage).toHaveBeenCalledOnce();
});

test('un échec générique de la lecture TikTok propose le MP4, pas de vérifier un compte', async () => {
  const p = liaison();
  const r = acp('tiktok', { url: 'https://www.tiktok.com/@a/video/1', essai: 0 });
  p.update({ error: 'Échec de la liaison ACP' });
  await expect(r).rejects.toThrow(/dépose le MP4/);
});

test('une source TikTok sans vidéo se termine après sa description, sans fragment', async () => {
  const p = liaison();
  const info = vi.fn();
  const r = acp('tiktok', { url: 'https://www.tiktok.com/@a/video/1', essai: 0 }, { info });
  p.update({ info: { desc: 'Film', author: 'a', duration: 3 }, subs: [] });
  p.update({ done: true });
  expect(await r).toEqual({ data: '', cut: false });
  expect(info).toHaveBeenCalledWith(expect.objectContaining({ subs: [] }));
  // Ailleurs, une fin sans fragment reste une réponse incomplète.
  const q = liaison();
  const s = acp('codex', { text: 'plan', images: [] });
  q.update({ done: true });
  await expect(s).rejects.toThrow(/incomplète/);
});

test('le dernier PNG reste utilisable quand le quota disparaît entre l’envoi et le retour', async () => {
  const { codex } = await import('../src/lib/acpMedia');
  const p = liaison();
  const suivi = vi.fn();
  const r = codex({ cmd: 'run', prompt: 'planche', requestId: 'film', files: [], timeout: 5000 }, new AbortController().signal, suivi);
  p.update({ started: true, limiteImages: 2 });
  expect(suivi).toHaveBeenCalledWith('sent', 2);
  p.update({ part: 'iVBORw0KGgo=' });
  p.update({ done: true, limiteImages: 0 });
  expect(await r).toMatchObject({ ok: true, limiteImages: 0, results: [{ url: 'data:image/png;base64,iVBORw0KGgo=' }] });
});

test.each([true, false, undefined])(
  'le dernier texte reste acquis et seul un accord explicite permet le suivant (%s)',
  async (suiteBrouillons) => {
    const p = liaison();
    const r = acp('claude-brouillon', { text: 'film', images: [] });
    p.update({ part: 'Texte' });
    p.update({ done: true, suiteBrouillons });
    expect(await r).toMatchObject({ data: 'Texte', suiteBrouillons: suiteBrouillons === true });
  },
);
