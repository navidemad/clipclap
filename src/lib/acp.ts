type Agent = 'grok' | 'claude' | 'codex' | 'codex-text' | 'claude-write' | 'codex-write' | 'tiktok';
export type Catalog = { plan: string; models: { value: string; name: string }[]; model: string; efforts: string[] };
type Writing = { model?: string; effort?: string; target?: string };
type Action =
  | { check: true; writing?: Writing }
  | { writing?: Writing; text: string; images: string[]; id?: string; duration?: number }
  | { collect: string }
  | { url: string; essai: number };
type Options = {
  signal?: AbortSignal;
  timeout?: number;
  started?: (stream: boolean) => void;
  part?: (text: string) => void;
  /** Description envoyée avant les fragments (source TikTok). */
  info?: (message: Record<string, unknown>) => void;
};
type Result = { data: string; cut: boolean; catalog?: Catalog };
const absent = 'Liaison locale indisponible. Redémarre le Studio, puis ouvre Dépannage si le problème continue.';

// Garder les détails inconnus hors du journal partagé. Les trois derniers messages sont ceux de Chrome,
// que la coquille de l'app reproduit (desktop/src/liaison.ts).
function rupture(message?: string): string {
  switch (message) {
    case 'Outils en cours d’installation':
      return 'Le Studio installe ses outils IA (environ 400 Mo, une seule fois). Réessaie dans quelques minutes.';
    case 'Outils indisponibles':
      return 'Outils IA indisponibles. Vérifie ta connexion Internet : le Studio réessaie tout seul.';
    case 'Failed to start native messaging host.':
      return 'Impossible de démarrer la liaison. Redémarre le Studio, puis ouvre Dépannage si le problème continue.';
    case 'Native host has exited.':
      return 'Liaison interrompue. Clique sur « Vérifier les comptes » dans la barre latérale.';
    case 'Error when communicating with the native messaging host.':
      return 'Liaison • réponse illisible. Redémarre le Studio.';
    default:
      return absent;
  }
}

/** Un port natif par demande. Seule la fin explicite valide les fragments reçus. */
export function acp(agent: Agent, action: Action, opts: Options = {}): Promise<Result> {
  const title =
    agent === 'tiktok'
      ? 'TikTok'
      : agent === 'grok'
        ? 'Grok Build'
        : agent.startsWith('claude')
          ? 'Claude Code'
          : agent === 'codex'
            ? 'Codex'
            : 'ChatGPT (Codex)';
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(new Error('Arrêté'));
    let port: chrome.runtime.Port;
    try {
      port = chrome.runtime.connectNative('fr.studio.acp');
    } catch {
      return reject(new Error(absent));
    }
    const parts: string[] = [];
    let finished = false;
    let started = false;
    let described = false;
    function finish(error?: string, cut = false, catalog?: Catalog) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', abort);
      port.disconnect();
      if (error) reject(new Error(error));
      else resolve({ data: parts.join(''), cut, ...(catalog && { catalog }) });
    }
    const abort = () => finish('Arrêté');
    const timer = setTimeout(() => finish(`${title} ne répond plus. Vérifie la liaison dans Dépannage.`), opts.timeout ?? 30 * 60000);
    opts.signal?.addEventListener('abort', abort, { once: true });
    port.onDisconnect.addListener(() => {
      finish(rupture(chrome.runtime.lastError?.message));
    });
    port.onMessage.addListener((msg) => {
      if (finished) return;
      if (agent === 'tiktok' && msg?.error)
        finish(msg.error === 'Échec de la liaison ACP' ? 'Lecture TikTok indisponible. Réessaie, ou dépose le MP4.' : msg.error);
      else if (agent === 'tiktok' && msg?.info && !described) {
        described = true;
        opts.info?.(msg);
      } else if (msg?.error?.startsWith('Copie locale indisponible')) finish(msg.error);
      else if (msg?.error?.startsWith('Modèle ou niveau')) finish(msg.error);
      else if ((agent === 'codex-text' || agent.endsWith('-write')) && msg?.error === 'Échec de la liaison ACP' && !started)
        finish(`${title} • Écriture indisponible. Vérifie le compte dans Dépannage, puis réessaie.`);
      else if (agent === 'grok' && msg?.error)
        finish(
          msg.error === 'Échec de la liaison ACP'
            ? started
              ? 'Grok n’a pas confirmé la vidéo. Vérifie la copie locale avant de relancer.'
              : 'Liaison Grok indisponible. Connecte Grok Build dans Dépannage.'
            : `Grok Build • ${msg.error}`,
        );
      else if (msg?.error) finish(`${title} • ${msg.error}. Vérifie le compte et son quota dans Dépannage.`);
      else if (msg?.started) {
        started = true;
        opts.started?.(msg.stream === true);
      } else if (typeof msg?.part === 'string') {
        parts.push(msg.part);
        opts.part?.(msg.part);
      } else if (msg?.done && (parts.length || 'check' in action || described)) finish(undefined, msg.cut === true, msg.catalog);
      else finish(`Réponse incomplète de ${title}. Vérifie la liaison dans Dépannage.`);
    });
    try {
      const message = { agent, ...action };
      if (new Blob([JSON.stringify(message)]).size > 48 * 1024 * 1024)
        return finish('Envoi trop volumineux. Réduis la taille des images ou le nombre de références.');
      port.postMessage(message);
    } catch {
      finish(absent);
    }
  });
}
