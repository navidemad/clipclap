import type { JobFile } from './acpMedia';
import type { CodeErreur, DefinitionWan, MoteurHiggsfield, Pont, SuiviWan } from './platform/contrat';
import { cause } from './platform/electron';

type Command =
  | { cmd: 'collect'; requestId: string }
  | {
      cmd: 'run';
      requestId: string;
      prompt: string;
      files: JobFile[];
      timeout: number;
      duration?: number;
      prix?: number;
      modele?: MoteurHiggsfield;
      definition?: DefinitionWan;
    };
type Mesures = { acceptationMs?: number; suiviWan?: SuiviWan };
type Reponse = (
  | { ok: true; results: { blob: Blob }[]; usd?: number }
  /** `submitted: false` : rien à récupérer ni à payer, la scène peut repartir avec une nouvelle confirmation. */
  | { ok: false; submitted: boolean; error: string; code: CodeErreur }
) &
  Mesures;

/** Même contrat que `grok` et `codex`, par le pont Higgsfield réservé au contexte de production. */
export async function magi(
  command: Command,
  signal: AbortSignal,
  progress?: (stage: 'sent' | 'receiving') => void,
  service: Pont['higgsfield'] = window.studio?.higgsfield,
): Promise<Reponse> {
  const id = command.requestId;
  const mesures: Mesures = {};
  // Une récupération porte sur une demande déjà payée : aucune erreur de lecture ne doit la faire oublier.
  let submitted = command.cmd === 'collect';
  const arreter = () => void service?.lacher?.(id);
  try {
    if (!service?.creer || !service.suivre)
      throw new Error('Les vidéos Higgsfield sont disponibles dans l’application de bureau ClipClap.');
    let usd: number | undefined;
    if (command.cmd === 'run') {
      if (!command.prix || !command.modele || !command.definition) throw new Error('Confirme le prix avant de lancer la vidéo.');
      if (signal.aborted) throw new Error('Arrêté');
      const { prompt, duration = 0, prix, modele, definition } = command;
      // À partir d'ici un silence du pont peut cacher une vidéo facturée.
      submitted = true;
      signal.addEventListener('abort', arreter);
      const debut = performance.now();
      const envoi = await service.creer({
        id,
        modele,
        definition,
        prompt,
        duree: duration,
        images: command.files.map((f) => f.data),
        prix,
      });
      if (envoi.etat !== 'acceptee') return { ok: false, submitted: envoi.etat === 'incertaine', error: envoi.message, code: envoi.code };
      if (modele === 'wan') mesures.acceptationMs = Math.round(performance.now() - debut);
      usd = envoi.usd;
      progress?.('sent');
    }
    if (signal.aborted) throw new Error('Arrêté');
    signal.addEventListener('abort', arreter);
    const suivi = await service.suivre(id, command.cmd === 'run' ? command.timeout : 5000);
    if (suivi.suiviWan) mesures.suiviWan = suivi.suiviWan;
    if (suivi.etat === 'attente' && command.cmd === 'run')
      return { ...mesures, ok: false, submitted, error: `Délai dépassé sans résultat (${command.timeout / 60000} min)`, code: 'delai' };
    if (suivi.etat !== 'prete') return { ...mesures, ok: false, submitted: suivi.etat !== 'echec', error: suivi.message, code: suivi.code };
    progress?.('receiving');
    return { ...mesures, ok: true, results: [{ blob: new Blob([suivi.video as Uint8Array<ArrayBuffer>], { type: 'video/mp4' }) }], usd };
  } catch (e) {
    return { ...mesures, ok: false, submitted, error: cause(e).message, code: 'panne' };
  } finally {
    signal.removeEventListener('abort', arreter);
  }
}
