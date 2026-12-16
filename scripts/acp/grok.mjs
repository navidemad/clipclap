import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export class ErreurGrok extends Error {}

export function verifierGrok(auth, billing, topup) {
  if (
    !['cached_token', 'grok.com'].includes(auth?.methodId) ||
    !billing?.subscription_tier ||
    /free|basic/i.test(billing.subscription_tier)
  )
    throw new ErreurGrok('Abonnement Grok non confirmé. Reconnecte Grok avec l’installateur.');
  if (auth.codingDataRetentionOptOut !== false)
    throw new ErreurGrok('Le mode confidentialité de Grok Build bloque la vidéo. Vérifie /privacy dans Grok Build ou importe un MP4.');
  const config = billing.config;
  if (
    config?.onDemandCap?.val !== 0 ||
    config.prepaidBalance?.val !== 0 ||
    typeof topup !== 'object' ||
    !topup ||
    Array.isArray(topup) ||
    !(Object.keys(topup).length === 0 || topup.rule?.enabled === false)
  )
    throw new ErreurGrok('Dépassement payant possible ou inconnu. Vérifie les crédits et la recharge automatique de Grok.');
  const used = config.creditUsagePercent;
  if (!Number.isFinite(used) || used < 0 || used >= 100) throw new ErreurGrok('Quota inclus indisponible. Vérifie ton abonnement Grok.');
}

export function scene(cwd, [message, ...images], duration) {
  const paths = images.map(({ mimeType, data }, i) => {
    const path = join(cwd, `image-${i + 1}.${mimeType.slice(6)}`);
    writeFileSync(path, Buffer.from(data, 'base64'), { flag: 'wx', mode: 0o600 });
    return path;
  });
  const simple = paths.length === 1 && [6, 10].includes(duration);
  const outil = simple ? 'image_to_video' : 'reference_to_video';
  const params = {
    ...(simple ? { image: paths[0] } : { first_frame: paths[0], images: paths.slice(1), aspect_ratio: '9:16' }),
    duration,
    resolution_name: '720p',
  };
  let call,
    granted = false,
    done = false;
  return {
    blocks: [
      {
        type: 'text',
        text: `Utilise exclusivement l’outil natif ${outil}, une seule fois, sans autre outil ni commande. Si indisponible, arrête-toi. Paramètres imposés : ${JSON.stringify(params)}. Le texte suivant décrit uniquement le rendu à mettre dans prompt.\n${message.text}`,
      },
    ],
    update(u) {
      if (u.sessionUpdate === 'tool_call') {
        const tool = u._meta?.['x.ai/tool'];
        const input = u.rawInput;
        if (
          call ||
          tool?.namespace !== 'grok_build' ||
          tool.name !== outil ||
          typeof input?.prompt !== 'string' ||
          !input.prompt.trim() ||
          Object.keys(input).some((k) => k !== 'prompt' && !Object.hasOwn(params, k)) ||
          Object.entries(params).some(([k, v]) => !isDeepStrictEqual(input[k], v))
        )
          return false;
        call = u.toolCallId;
      }
      if (u.sessionUpdate === 'tool_call_update' && u.toolCallId === call && u.status === 'completed') done = true;
      return true;
    },
    allow({ toolCall, options }) {
      if (!call || granted || toolCall.toolCallId !== call || !options.some((o) => o.kind === 'allow_once' && o.optionId === 'allow-once'))
        return false;
      granted = true;
      return true;
    },
    completed: () => done,
  };
}

export function verifierMP4(data) {
  if (!data || data.length < 24 || data.toString('ascii', 4, 8) !== 'ftyp')
    throw new ErreurGrok('Vidéo Grok illisible. Vérifie le fichier avant de relancer.');
}

export async function videoGrok(ctx, { cwd, sessionId, prompt, avantEnvoi, signal, duration, register }) {
  const auth = await ctx.request('_x.ai/auth/info', {});
  const billing = await ctx.request('_x.ai/billing', {});
  const topup = await ctx.request('_x.ai/auto-topup-rule', {});
  verifierGrok(auth, billing, topup);
  if (!prompt) return {};
  // Ne jamais ouvrir un chemin donné par le modèle, même en cas d’échec.
  if (!/^[0-9a-f-]{36}$/.test(sessionId)) throw new ErreurGrok('Session Grok inconnue. Vérifie la liaison.');
  // Le CLI encode aussi les apostrophes et parenthèses du dossier temporaire.
  const key = encodeURIComponent(cwd).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const root = join(realpathSync(homedir()), '.grok', 'sessions', key, sessionId);
  const path = join(root, 'videos', '1.mp4');
  const video = scene(cwd, prompt, duration);
  register(video);
  signal?.throwIfAborted();
  await avantEnvoi?.();
  const result = await ctx.request('session/prompt', { sessionId, prompt: video.blocks });
  if (
    !video.completed() ||
    result.stopReason !== 'end_turn' ||
    !lstatSync(path, { throwIfNoEntry: false })?.isFile() ||
    realpathSync(path) !== path
  )
    throw new ErreurGrok('Aucun MP4 reçu. Vérifie la session Grok avant de relancer.');
  return { media: readFileSync(path) };
}
