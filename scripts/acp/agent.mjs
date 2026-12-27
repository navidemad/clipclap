import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { client, methods, ndJsonStream } from '@agentclientprotocol/sdk/unstable';

import { ErreurSure, environnement, verifierCLI, verifierCompte } from './gardes.mjs';

import { ErreurGrok, videoGrok } from './grok.mjs';
import { configureWriting } from './modeles.mjs';

const systemPrompt = 'Tu écris des scénarios en français. Réponds uniquement en Markdown. Aucun outil.';
// Claude écrit seulement : aucun outil, aucun réglage, serveur MCP ou historique de la machine.
const optionsClaude = {
  tools: [],
  settingSources: [],
  strictMcpConfig: true,
  allowDangerouslySkipPermissions: false,
  persistSession: false,
  promptSuggestions: false,
  model: 'opus',
  systemPrompt,
};
const config = {
  forced_login_method: 'chatgpt',
  model_provider: 'openai',
  features: {
    hooks: false,
    plugins: false,
    shell_tool: false,
    unified_exec: false,
    multi_agent: false,
    apps: false,
    view_image: false,
  },
  mcp_servers: {},
  web_search: 'disabled',
  model_reasoning_effort: 'low',
  sandbox_mode: 'read-only',
  approval_policy: 'on-request',
};

export async function lancer(
  agent,
  prompt,
  { signal, exe, adaptateur = [], duration, avantEnvoi, apercu, writing, timeout = 1800000, modeTexte = false } = {},
) {
  const grok = agent === 'grok';
  const claude = agent === 'claude';
  if (!grok && !claude && agent !== 'codex') throw new Error('Agent inconnu');
  const env = environnement(process.env);
  exe ??= Bun.which(agent);
  if (!exe || exe.includes('/node_modules/.bin/')) throw new Error(`CLI local introuvable • ${agent}`);
  const cwd = mkdtempSync(join(tmpdir(), 'studio-acp-'));
  let proc, timer;
  function arreter() {
    if (!proc?.pid || proc.exitCode !== null) return;
    if (process.platform === 'win32') {
      spawnSync('taskkill.exe', ['/pid', String(proc.pid), '/t', '/f'], { windowsHide: true });
      return;
    }
    try {
      process.kill(-proc.pid, 'SIGTERM');
    } catch {
      proc.kill();
    }
  }
  try {
    if (grok) {
      for (const app of ['CLAUDE', 'CURSOR', 'CODEX']) {
        for (const type of ['HOOKS', 'MCPS', 'SKILLS', 'RULES', 'AGENTS']) env[`GROK_${app}_${type}_ENABLED`] = '0';
      }
      env.GROK_AUTO_PERMISSION_MODE = '0';
    } else {
      const status = spawnSync(exe, claude ? ['auth', 'status', '--json'] : ['login', 'status'], {
        env,
        cwd,
        timeout: 15000,
        encoding: 'utf8',
      });
      if (status.status !== 0) throw new ErreurSure(`Connexion requise • ${agent}`, 'connexion');
      verifierCLI(agent, claude ? status.stdout : status.stdout + status.stderr);
      if (claude) env.CLAUDE_CODE_EXECUTABLE = exe;
      else
        Object.assign(env, {
          CODEX_PATH: exe,
          MODEL_PROVIDER: 'openai',
          INITIAL_AGENT_MODE: 'read-only',
          CODEX_CONFIG: JSON.stringify({
            ...config,
            features: { ...config.features, image_generation: !modeTexte },
            ...(modeTexte && { developer_instructions: systemPrompt }),
          }),
        });
    }
    proc = spawn(
      grok ? exe : process.execPath,
      grok ? ['agent', 'stdio'] : [...adaptateur, claude ? '--adaptateur-claude' : '--adaptateur'],
      {
        cwd,
        env,
        detached: process.platform !== 'win32',
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    );
    const flux = ndJsonStream(Writable.toWeb(proc.stdin), Readable.toWeb(proc.stdout), { maxMessageBytes: 64 * 1024 * 1024 });
    const acp = client({ name: 'clipclap' });
    let texte = '',
      image,
      appel,
      sessionId;
    let video;
    acp.onRequest(methods.client.session.requestPermission, ({ params }) => {
      if (params.sessionId === sessionId && video?.allow(params)) return { outcome: { outcome: 'selected', optionId: 'allow-once' } };
      return { outcome: { outcome: 'cancelled' } };
    });
    acp.onNotification(methods.client.session.update, ({ params }) => {
      if (params.sessionId !== sessionId) return;
      const u = params.update;
      if (grok) {
        if (video && !video.update(u)) arreter();
        return;
      }
      if (u.sessionUpdate === 'agent_message_chunk' && u.content.type === 'text') {
        texte += u.content.text;
        if (modeTexte && prompt) apercu?.(texte);
      }
      if (u.sessionUpdate === 'tool_call' && u.title === 'Image generation') appel = u.toolCallId;
      if (u.sessionUpdate === 'tool_call_update' && appel && u.toolCallId === appel && u.status === 'completed') {
        const bloc = u.content?.find((b) => b.type === 'content' && b.content.type === 'image')?.content;
        if (bloc) image = Buffer.from(bloc.data, 'base64');
      }
    });
    signal?.addEventListener('abort', arreter, { once: true });
    signal?.throwIfAborted();
    timer = setTimeout(arreter, timeout);
    return await acp.connectWith(flux, async (ctx) => {
      const init = await ctx.request(methods.agent.initialize, { protocolVersion: 1, clientCapabilities: {} });
      if (!init.agentCapabilities.promptCapabilities?.image) throw new Error('Référence image non prise en charge');
      if (grok && !['cached_token', 'grok.com'].includes((await ctx.request('_x.ai/auth/info', {})).methodId))
        throw new ErreurGrok('Connexion requise. Relance l’installateur et connecte Grok.', 'connexion');
      const session = await ctx.request(methods.agent.session.new, {
        cwd,
        mcpServers: [],
        ...(claude && { _meta: { claudeCode: { options: optionsClaude } } }),
      });
      sessionId = session.sessionId;
      if (grok)
        return videoGrok(ctx, {
          cwd,
          sessionId,
          prompt,
          avantEnvoi,
          signal,
          duration,
          register(v) {
            video = v;
          },
        });
      if (!claude && session.modes?.currentModeId !== 'read-only') throw new Error('Lecture seule requise');
      const controle = async () => {
        const auth = await ctx.request(methods.agent.auth.status, {});
        const quota = await ctx.request(methods.agent.quota.status, {});
        return { bilan: verifierCompte(agent, auth, quota), account: auth.accounts.find((a) => a.active), quota };
      };
      const { bilan: avant, account, quota } = await controle();
      const catalog = writing
        ? await configureWriting(
            agent,
            session.configOptions,
            writing,
            account,
            quota,
            (configId, value) => ctx.request(methods.agent.session.setConfigOption, { sessionId, configId, value }),
            !prompt,
          )
        : undefined;
      if (!prompt) return { avant, catalog, quota: avant.quota };
      signal?.throwIfAborted();
      await avantEnvoi?.(avant);
      const resultat = await ctx.request(methods.agent.session.prompt, { sessionId, prompt });
      if (resultat.stopReason !== 'end_turn' && !(modeTexte && resultat.stopReason === 'max_tokens' && texte))
        throw new Error(`Tour incomplet • ${resultat.stopReason}`);
      // Si le dernier appel a vidé le quota, conserver le résultat avant de sortir.
      const apres = await controle()
        .then((c) => c.bilan)
        .catch(() => ({ erreur: 'Quota indisponible ou incertain après la génération' }));
      return { texte, image, avant, apres, cut: resultat.stopReason === 'max_tokens' };
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', arreter);
    arreter();
    rmSync(cwd, { recursive: true, force: true });
  }
}

export const consigne =
  'Utilise exclusivement l’outil natif image_gen de Codex pour générer exactement une image avec les références jointes si présentes. Aucun autre outil, aucun script, aucune commande, aucun accès disque ou web, aucun appel d’API externe. Ne lance aucune seconde génération. Si l’outil est indisponible, signale-le. Le texte suivant décrit uniquement le rendu visuel.\n';
