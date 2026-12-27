import { codeConnu, ErreurService } from './erreurs';
import type { Action, Agent, Catalog, CodeErreur, Evenement } from './platform/contrat';
import { lireQuota, type Mesure } from './quota';

export type { Catalog } from './platform/contrat';

type Reponse = Record<string, unknown> & { error?: string; code?: unknown; catalog?: Catalog; quota?: unknown };
type Options = {
  signal?: AbortSignal;
  timeout?: number;
  started?: (stream: boolean, limiteImages?: number) => void;
  part?: (text: string) => void;
  /** Description envoyée avant les fragments (source TikTok). */
  info?: (message: Record<string, unknown>) => void;
};
type Result = { suiteBrouillons?: boolean; limiteImages?: number; data: string; cut: boolean; catalog?: Catalog; quota?: Mesure[] };
export const liaisonIndisponible = 'Liaison locale indisponible. Redémarre ClipClap, puis ouvre Aide si le problème continue.';

// Garder les détails inconnus hors du journal partagé. Les trois derniers messages sont ceux de Chrome,
// que la coquille de l'app reproduit (desktop/src/liaison.ts).
function rupture(message?: string): string {
  switch (message) {
    case 'Outils en cours d’installation':
      return 'ClipClap installe ses outils IA et de montage. Suis l’avancement dans Comptes. Réessaie dans quelques minutes.';
    case 'Outils indisponibles':
      return 'Outils IA indisponibles. Vérifie ta connexion Internet : ClipClap réessaie tout seul.';
    case 'Failed to start native messaging host.':
      return 'Impossible de démarrer la liaison. Redémarre ClipClap, puis ouvre Aide si le problème continue.';
    case 'Native host has exited.':
      return 'Liaison interrompue. Ouvre Comptes : ClipClap vérifie la liaison tout seul.';
    case 'Error when communicating with the native messaging host.':
      return 'Liaison • réponse illisible. Redémarre ClipClap.';
    default:
      return liaisonIndisponible;
  }
}

/** Un port natif par demande. Seule la fin explicite valide les fragments reçus. */
export function acp(agent: Agent, action: Action, opts: Options = {}): Promise<Result> {
  const titles: Partial<Record<Agent, string>> = {
    tiktok: 'TikTok',
    grok: 'Grok Build',
    claude: 'Claude',
    'claude-brouillon': 'Claude',
    codex: 'Codex',
  };
  const title = titles[agent] ?? 'ChatGPT (Codex)';
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(new Error('Arrêté'));
    let annuler: (() => void) | undefined;
    const parts: string[] = [];
    let finished = false;
    let started = false;
    let described = false;
    function clore() {
      if (finished) return false;
      finished = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', abort);
      annuler?.();
      return true;
    }
    function echouer(message: string, code: CodeErreur = 'liaison') {
      if (clore()) reject(new ErreurService(message, code));
    }
    const abort = () => echouer('Arrêté', 'panne');
    // Une demande partie qui reste sans réponse a dépassé le délai choisi. Avant son départ, c’est l’outil local qui ne répond pas.
    const timer = setTimeout(
      () => echouer(`${title} ne répond plus. Vérifie la liaison dans Comptes.`, started ? 'delai' : 'liaison'),
      opts.timeout ?? 30 * 60000,
    );
    opts.signal?.addEventListener('abort', abort, { once: true });
    function recevoir(e: Evenement) {
      if (finished) return;
      if ('fin' in e) return echouer(rupture(e.erreur));
      const msg = e.message as Reponse | undefined;
      if (msg?.error != null && typeof msg.error !== 'string') return echouer(rupture());
      const code = codeConnu(msg?.code) ?? 'liaison';
      const muette = msg?.error === 'Échec de la liaison ACP';
      if (agent === 'tiktok' && msg?.error)
        echouer(muette ? 'Lecture TikTok indisponible. Réessaie, ou dépose le MP4.' : msg.error, 'panne');
      else if (agent === 'tiktok' && msg?.info && !described) {
        described = true;
        opts.info?.(msg);
      } else if (msg?.error?.startsWith('Copie locale indisponible') || msg?.error?.startsWith('Modèle ou niveau'))
        echouer(msg.error, code);
      else if (
        (agent === 'claude' || agent === 'claude-brouillon' || agent === 'codex-text' || agent.endsWith('-write')) &&
        muette &&
        !started
      )
        echouer(`${title} • Écriture indisponible. Vérifie le compte dans Comptes, puis réessaie.`);
      else if (agent === 'grok' && msg?.error) {
        if (!muette) echouer(`Grok Build • ${msg.error}`, code);
        else if (started) echouer('Grok n’a pas confirmé la vidéo. Vérifie la copie locale avant de relancer.', 'panne');
        else echouer('Liaison Grok indisponible. Connecte Grok Build dans Comptes.');
      } else if (msg?.error) echouer(`${title} • ${msg.error}. Vérifie le compte et son quota dans Comptes.`, code);
      else if (msg?.started) {
        started = true;
        if (typeof msg.limiteImages === 'number') opts.started?.(msg.stream === true, msg.limiteImages);
        else opts.started?.(msg.stream === true);
      } else if (typeof msg?.part === 'string') {
        parts.push(msg.part);
        opts.part?.(msg.part);
      } else if (msg?.done && (parts.length || 'check' in action || described)) {
        const quota = lireQuota(msg.quota);
        if (clore())
          resolve({
            data: parts.join(''),
            ...(agent === 'claude-brouillon' && { suiteBrouillons: msg.suiteBrouillons === true }),
            ...(typeof msg.limiteImages === 'number' && { limiteImages: msg.limiteImages }),
            cut: msg.cut === true,
            ...(msg.catalog && { catalog: msg.catalog }),
            ...(quota && { quota }),
          });
      } else echouer(`Réponse incomplète de ${title}. Vérifie la liaison dans Comptes.`);
    }
    try {
      const message = { agent, ...action };
      if (new Blob([JSON.stringify(message)]).size > 48 * 1024 * 1024)
        return echouer('Envoi trop volumineux. Réduis la taille des images ou le nombre de références.', 'panne');
      annuler = window.studio.liaison.demander(message, recevoir);
      if (finished) annuler();
    } catch {
      echouer(liaisonIndisponible);
    }
  });
}
