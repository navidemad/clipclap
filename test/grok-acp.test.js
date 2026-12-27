// @vitest-environment node
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { scene, verifierGrok, verifierMP4, videoGrok } from '../scripts/acp/grok.mjs';
import { demande } from '../scripts/acp/protocole.mjs';

vi.mock('node:os', async (importOriginal) => {
  const os = await importOriginal();
  return { ...os, homedir: vi.fn(os.homedir) };
});
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal();
  return { ...fs, lstatSync: vi.fn(fs.lstatSync), readFileSync: vi.fn(fs.readFileSync) };
});

const auth = { methodId: 'cached_token', codingDataRetentionOptOut: false };
const config = { onDemandCap: { val: 0 }, prepaidBalance: { val: 0 }, creditUsagePercent: 13 };
const billing = { subscription_tier: 'SuperGrok', config };
test('le compte Grok doit exclure clé, recharge, dépassement et crédits achetés avant chaque vidéo', () => {
  verifierGrok(auth, billing, {});
  expect(() => verifierGrok({ ...auth, methodId: 'xai.api_key' }, billing, {})).toThrow();
  for (const change of [
    { creditUsagePercent: 100 },
    { creditUsagePercent: null },
    { onDemandCap: undefined },
    { onDemandCap: { val: 10 } },
    { prepaidBalance: { val: 1 } },
  ])
    expect(() => verifierGrok(auth, { ...billing, config: { ...config, ...change } }, {})).toThrow();
  for (const rule of [undefined, { rule: { enabled: true } }, { raw: '?' }]) expect(() => verifierGrok(auth, billing, rule)).toThrow();
  expect(() => verifierGrok({ ...auth, codingDataRetentionOptOut: true }, billing, {})).toThrow(/confidentialité/);
});

test('la vidéo exige une image de départ et sa récupération ne peut désigner aucun chemin', () => {
  const id = crypto.randomUUID();
  const q = { agent: 'grok', id, duration: 6, text: 'Scène', images: ['data:image/jpeg;base64,QQ=='] };
  expect(demande(q)).toMatchObject({ agent: 'grok', id, modeTexte: false });
  expect(demande({ agent: 'grok', collect: id })).toEqual({ agent: 'grok', collect: id });
  expect(() => demande({ ...q, images: [] })).toThrow();
  expect(() => demande({ ...q, collect: '../ailleurs' })).toThrow();
  expect(() => demande({ ...q, writing: {} })).toThrow();
  expect(() => verifierMP4(Buffer.from('Voici la vidéo : fichier.mp4'))).toThrow();
});

test('une seule autorisation pour les images de cette scène, jamais pour un autre fichier ou une commande', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  try {
    const img = { mimeType: 'image/png', data: 'QQ==' };
    const make = () => scene(dir, [{ text: 'un sourire' }, img, img], 8);
    const rawInput = {
      first_frame: join(dir, 'image-1.png'),
      images: [join(dir, 'image-2.png')],
      prompt: 'un sourire',
      duration: 8,
      resolution_name: '720p',
      aspect_ratio: '9:16',
    };
    const event = {
      sessionUpdate: 'tool_call',
      toolCallId: 'clip',
      rawInput,
      _meta: { 'x.ai/tool': { namespace: 'grok_build', name: 'reference_to_video' } },
    };
    const video = make();
    expect(video.update({ ...event, rawInput: { ...rawInput, images: ['secret.png'] } })).toBe(false);
    expect(video.update({ ...event, rawInput: { ...rawInput, last_frame: '/secret' } })).toBe(false);
    expect(video.update({ ...event, _meta: { 'x.ai/tool': { namespace: 'grok_build', name: 'run_terminal_command' } } })).toBe(false);
    expect(video.update(event)).toBe(true);
    const options = [{ kind: 'allow_once', optionId: 'allow-once' }];
    const request = { options, toolCall: { toolCallId: 'clip' } };
    expect(video.allow({ ...request, toolCall: { toolCallId: 'commande' } })).toBe(false);
    expect(video.allow({ ...request, options: [{ kind: 'allow_always', optionId: 'always-allow' }] })).toBe(false);
    expect(video.allow(request)).toBe(true);
    expect(video.allow(request)).toBe(false);
    expect(video.update(event)).toBe(false);
    video.update({ sessionUpdate: 'tool_call_update', toolCallId: 'clip', status: 'failed' });
    expect(video.completed()).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test.each([1, 2])('Grok doit copier le texte complet dans le JSON, même avec %i image(s)', (count) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  try {
    const prompt = 'Soft light on the skater’s face.\nRÉPLIQUE 1 — LA PATINEUSE : "Je reste."';
    const img = { mimeType: 'image/png', data: 'QQ==' };
    const video = scene(dir, [{ text: prompt }, ...Array(count).fill(img)], 6);
    const name = count === 1 ? 'image_to_video' : 'reference_to_video';
    const text = video.blocks[0].text;
    expect(text).toContain(name);
    expect(text).toContain('quota inclus');
    const rawInput = JSON.parse(text.slice(text.indexOf('{')));
    expect(rawInput.prompt).toBe(prompt);
    expect(rawInput).toMatchObject({ duration: 6, resolution_name: '720p' });
    const toolCallId = 'plan';
    const event = { sessionUpdate: 'tool_call', toolCallId, rawInput, _meta: { 'x.ai/tool': { namespace: 'grok_build', name } } };
    expect(video.update(event)).toBe(true);
    // Grok Build ajoute un discriminant après l'appel initial, avant de demander la permission.
    expect(rawInput).not.toHaveProperty('variant');
    const enriched = { variant: count === 1 ? 'ImageToVideo' : 'ReferenceToVideo', ...rawInput };
    expect(video.update({ sessionUpdate: 'tool_call_update', toolCallId, rawInput: enriched })).toBe(true);
    const options = [{ kind: 'allow_once', optionId: 'allow-once' }];
    expect(video.allow({ options, toolCall: { toolCallId, rawInput: enriched } })).toBe(true);
    video.update({ sessionUpdate: 'tool_call_update', toolCallId, status: 'completed' });
    expect(video.completed()).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test.each([
  { variant: 'ReferenceToVideo' },
  { variant: 'ImageToVideo', last_frame: 'autre.png' },
  { variant: 'ImageToVideo', prompt: 'Autre scène' },
])('la variante ne permet pas de substituer un outil, une image ou le texte à la demande de permission (%j)', (change) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  try {
    const video = scene(dir, [{ text: 'Plan fixe' }, { mimeType: 'image/png', data: 'QQ==' }], 6);
    const rawInput = { prompt: 'Plan fixe', image: join(dir, 'image-1.png'), duration: 6, resolution_name: '720p' };
    const toolCallId = 'plan';
    const tool = { namespace: 'grok_build', name: 'image_to_video' };
    expect(video.update({ sessionUpdate: 'tool_call', toolCallId, rawInput, _meta: { 'x.ai/tool': tool } })).toBe(true);
    const toolCall = { toolCallId, rawInput: { ...rawInput, ...change } };
    expect(video.allow({ options: [{ kind: 'allow_once', optionId: 'allow-once' }], toolCall })).toBe(false);
    expect(video.refused()).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test.each(['appel', 'mise à jour', 'autorisation'])('un seul caractère modifié bloque la vidéo dès l’étape %s', (step) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  try {
    const prompt = 'Slow push in.\nRÉPLIQUE 1 — LINA : "Reste !"';
    const video = scene(dir, [{ text: prompt }, { mimeType: 'image/png', data: 'QQ==' }], 6);
    const rawInput = { prompt, image: join(dir, 'image-1.png'), duration: 6, resolution_name: '720p' };
    const altered = { ...rawInput, prompt: prompt.replace('!', '?') };
    const toolCallId = 'plan';
    const event = { sessionUpdate: 'tool_call', toolCallId, _meta: { 'x.ai/tool': { namespace: 'grok_build', name: 'image_to_video' } } };
    expect(video.update({ ...event, rawInput: step === 'appel' ? altered : rawInput })).toBe(step !== 'appel');
    if (step === 'mise à jour') expect(video.update({ sessionUpdate: 'tool_call_update', toolCallId, rawInput: altered })).toBe(false);
    const options = [{ kind: 'allow_once', optionId: 'allow-once' }];
    expect(video.allow({ options, toolCall: { toolCallId, rawInput: step === 'autorisation' ? altered : rawInput } })).toBe(false);
    video.update({ sessionUpdate: 'tool_call_update', toolCallId, status: 'completed' });
    expect(video.completed()).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('une reformulation reste identifiable si le refus coupe ACP, sans renvoyer le scénario ni réessayer', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'studio-test-'));
  let video;
  let envois = 0;
  const ctx = {
    async request(method, params) {
      if (method === '_x.ai/auth/info') return auth;
      if (method === '_x.ai/billing') return billing;
      if (method === '_x.ai/auto-topup-rule') return {};
      expect(method).toBe('session/prompt');
      envois++;
      const text = params.prompt[0].text;
      const rawInput = JSON.parse(text.slice(text.indexOf('{')));
      video.update({
        sessionUpdate: 'tool_call',
        toolCallId: 'plan',
        _meta: { 'x.ai/tool': { namespace: 'grok_build', name: 'image_to_video' } },
        rawInput: { ...rawInput, prompt: 'Reformulation' },
      });
      throw new Error('Détail privé');
    },
  };
  try {
    const prompt = [{ text: 'Scénario privé' }, { mimeType: 'image/png', data: 'QQ==' }];
    const run = videoGrok(ctx, {
      cwd,
      sessionId: crypto.randomUUID(),
      prompt,
      duration: 6,
      register: (v) => {
        video = v;
      },
    });
    await expect(run).rejects.toThrow(/^Grok a modifié la consigne\. Vérifie la scène avant de relancer\.$/);
    expect(envois).toBe(1);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('les vérifications Grok se chevauchent mais une recharge active interdit toujours l’envoi', async () => {
  const solde = Promise.withResolvers();
  const appels = [];
  const lecture = videoGrok(
    {
      request: async (method) => {
        appels.push(method);
        if (method === '_x.ai/auth/info') return auth;
        if (method === '_x.ai/billing') return solde.promise;
        if (method === '_x.ai/auto-topup-rule') return { rule: { enabled: true } };
        throw Error('Envoi inattendu');
      },
    },
    { prompt: [] },
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  const simultane = appels.includes('_x.ai/auto-topup-rule');
  solde.resolve(billing);
  await expect(lecture).rejects.toThrow();
  expect(simultane).toBe(true);
  expect(appels).not.toContain('session/prompt');
});

test.each([
  { incident: 'autorisation inconnue', autorisation: false, fichier: 'absent', erreur: /^Autorisation vidéo non confirmée/ },
  {
    incident: 'outil en échec avant autorisation',
    autorisation: false,
    fichier: 'absent',
    statut: 'failed',
    erreur: /^Grok a signalé un échec vidéo\. Consulte sa session et ne relance pas cette demande\.$/,
  },
  {
    incident: 'fichier présent et aucune autorisation observée',
    autorisation: false,
    erreur: /^Un fichier \.mp4 est présent dans la session Grok\. Vérifie-le, puis ajoute-le à la main\.$/,
  },
  {
    incident: 'outil encore en cours malgré le fichier',
    autorisation: false,
    statut: 'in_progress',
    erreur: /^Autorisation vidéo non confirmée/,
  },
  {
    incident: 'outil terminé mais tour interrompu sans autorisation',
    autorisation: false,
    stopReason: 'cancelled',
    erreur: /^Autorisation vidéo non confirmée/,
  },
  {
    incident: 'autre appel en échec',
    autorisation: false,
    statut: 'failed',
    autreAppel: true,
    erreur: /^Autorisation vidéo non confirmée/,
  },
  { incident: 'dossier lié sans autorisation', autorisation: false, fichier: 'lien', erreur: /^Autorisation vidéo non confirmée/ },
  { incident: 'autorisation reçue après la fin', autorisation: 'tardive', erreur: /^Fin de la vidéo non confirmée/ },
  { incident: 'échec après autorisation', statut: 'failed', erreur: /^Grok a signalé un échec vidéo/ },
  { incident: 'échec puis fin', statut: ['failed', 'completed'], erreur: /^Grok a signalé un échec vidéo/ },
  { incident: 'fin puis échec', statut: ['completed', 'failed'], erreur: /^Grok a signalé un échec vidéo/ },
  { incident: 'tour', stopReason: 'cancelled', erreur: /^Tour Grok interrompu/ },
  { incident: 'fichier absent', fichier: 'absent', erreur: /^Grok a terminé, mais le MP4 manque/ },
  { incident: 'emplacement', fichier: 'lien', erreur: /^Emplacement du MP4 refusé/ },
  { incident: 'aucun', erreur: null },
])('la liaison indique quoi faire avant une seconde génération ($incident)', async (cas) => {
  const { autorisation = true, autreAppel = false, erreur, fichier = 'présent', statut = 'completed', stopReason = 'end_turn' } = cas;
  const statuts = [statut].flat();
  vi.mocked(lstatSync).mockClear();
  vi.mocked(readFileSync).mockClear();
  const dossier = realpathSync(mkdtempSync(join(tmpdir(), 'studio-test-')));
  vi.mocked(homedir).mockReturnValueOnce(dossier);
  try {
    const cwd = join(dossier, 'travail');
    mkdirSync(cwd);
    const sessionId = crypto.randomUUID();
    const session = join(dossier, '.grok', 'sessions', encodeURIComponent(cwd), sessionId);
    const videos = join(session, 'videos');
    const cheminMP4 = join(videos, '1.mp4');
    const mp4 = Buffer.concat([Buffer.alloc(4), Buffer.from('ftyp'), Buffer.alloc(16)]);
    const autreDossier = join(dossier, 'autre');
    mkdirSync(autreDossier);
    const autreMP4 = join(autreDossier, '1.mp4');
    writeFileSync(autreMP4, 'Autre fichier');
    if (fichier === 'lien') {
      mkdirSync(session, { recursive: true });
      symlinkSync(autreDossier, videos, 'junction');
    } else {
      mkdirSync(videos, { recursive: true });
      if (fichier !== 'absent') writeFileSync(cheminMP4, mp4);
    }
    let video;
    let envois = 0;
    const demande = videoGrok(
      {
        async request(method, params) {
          if (method === '_x.ai/auth/info') return auth;
          if (method === '_x.ai/billing') return billing;
          if (method === '_x.ai/auto-topup-rule') return {};
          expect(method).toBe('session/prompt');
          envois++;
          const text = params.prompt[0].text;
          const rawInput = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1));
          const toolCallId = 'plan';
          const tool = { namespace: 'grok_build', name: 'image_to_video' };
          expect(video.update({ sessionUpdate: 'tool_call', toolCallId, rawInput, _meta: { 'x.ai/tool': tool } })).toBe(true);
          function autoriser() {
            const options = [{ kind: 'allow_once', optionId: 'allow-once' }];
            expect(video.allow({ options, toolCall: { toolCallId } })).toBe(true);
          }
          if (autorisation === true) autoriser();
          for (const status of statuts) {
            video.update({
              sessionUpdate: 'tool_call_update',
              toolCallId: autreAppel ? 'autre' : toolCallId,
              status,
              rawOutput: { path: autreMP4 },
              content: [{ type: 'content', content: { type: 'text', text: 'Détail privé' } }],
            });
          }
          if (autorisation === 'tardive') autoriser();
          return { stopReason };
        },
      },
      {
        cwd,
        sessionId,
        prompt: [{ text: 'Plan fixe' }, { mimeType: 'image/png', data: 'QQ==' }],
        duration: 6,
        register: (v) => {
          video = v;
        },
      },
    );
    if (erreur) await expect(demande).rejects.toThrow(erreur);
    else await expect(demande).resolves.toEqual({ media: mp4 });
    expect(envois).toBe(1);
    if (autorisation !== true || statuts.includes('failed')) {
      expect(readFileSync).not.toHaveBeenCalled();
      const cheminsInspectés = vi.mocked(lstatSync).mock.calls.map(([path]) => path);
      expect(cheminsInspectés).not.toContain(autreMP4);
      if (fichier === 'lien' || statut !== 'completed' || stopReason !== 'end_turn') expect(cheminsInspectés).not.toContain(cheminMP4);
    }
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});
