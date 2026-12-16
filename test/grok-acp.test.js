import { expect, test } from 'vitest';
import { verifierGrok, verifierMP4 } from '../scripts/acp/grok.mjs';
import { demande } from '../scripts/acp/protocole.mjs';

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
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { scene } = await import('../scripts/acp/grok.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'studio-test-'));
  try {
    const img = { mimeType: 'image/png', data: 'QQ==' };
    const make = () => scene(dir, [{ text: 'scène' }, img, img], 8);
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
