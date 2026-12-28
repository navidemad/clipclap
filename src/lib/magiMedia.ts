import type { JobFile } from './acpMedia';
import { demandePayante } from './demandeMedia';
import type {
  CodeErreur,
  DefinitionWan,
  DemandeMagi,
  DemandeSeedance,
  EnvoiMagi,
  EnvoiSeedance,
  MoteurPayant,
  SuiviMagi,
  SuiviWan,
} from './platform/contrat';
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
      modele?: MoteurPayant;
      definition?: DefinitionWan;
    };
type Mesures = { acceptationMs?: number; suiviWan?: SuiviWan };
type Reponse = (
  | { ok: true; results: { blob: Blob }[]; usd?: number; credits?: number }
  /** `submitted: false` : rien à récupérer, la scène peut repartir avec une nouvelle confirmation. Rien n’est dû non plus, sauf `payee`. */
  | { ok: false; submitted: boolean; error: string; code: CodeErreur; payee?: 'inconnu' }
) &
  Mesures;

type ServicePayant = {
  creer?(demande: DemandeMagi | DemandeSeedance): Promise<EnvoiMagi | EnvoiSeedance>;
  suivre?(id: string, delai: number): Promise<SuiviMagi>;
  lacher?(id: string): Promise<void>;
};

/** Même contrat que `grok` et `codex`, par le pont d’un service payant (Higgsfield ou Dreamina), réservé au contexte de production. */
export async function magi(
  command: Command,
  signal: AbortSignal,
  progress?: (stage: 'sent' | 'receiving') => void,
  service: ServicePayant | undefined = window.studio?.higgsfield,
): Promise<Reponse> {
  const id = command.requestId;
  const mesures: Mesures = {};
  // Une récupération porte sur une demande déjà payée : aucune erreur de lecture ne doit la faire oublier.
  let submitted = command.cmd === 'collect';
  const arreter = () => void service?.lacher?.(id);
  try {
    if (!service?.creer || !service.suivre) throw new Error('Les vidéos payantes sont disponibles dans l’application de bureau ClipClap.');
    let facture: { usd?: number; credits?: number } = {};
    if (command.cmd === 'run') {
      const demande = demandePayante(command);
      if (signal.aborted) throw new Error('Arrêté');
      // À partir d'ici un silence du pont peut cacher une vidéo facturée.
      submitted = true;
      signal.addEventListener('abort', arreter);
      const debut = performance.now();
      const envoi = await service.creer(demande);
      if (envoi.etat !== 'acceptee') return { ok: false, submitted: envoi.etat === 'incertaine', error: envoi.message, code: envoi.code };
      if (demande.modele === 'wan') mesures.acceptationMs = Math.round(performance.now() - debut);
      facture = 'usd' in envoi ? { usd: envoi.usd } : { credits: envoi.credits };
      progress?.('sent');
    }
    if (signal.aborted) throw new Error('Arrêté');
    signal.addEventListener('abort', arreter);
    const suivi = await service.suivre(id, command.cmd === 'run' ? command.timeout : 5000);
    if (suivi.suiviWan) mesures.suiviWan = suivi.suiviWan;
    if (suivi.etat === 'attente' && command.cmd === 'run')
      return { ...mesures, ok: false, submitted, error: `Délai dépassé sans résultat (${command.timeout / 60000} min)`, code: 'delai' };
    if (suivi.etat !== 'prete')
      return {
        ...mesures,
        ok: false,
        submitted: suivi.etat !== 'echec',
        error: suivi.message,
        code: suivi.code,
        ...(suivi.payee && { payee: suivi.payee }),
      };
    progress?.('receiving');
    return {
      ...mesures,
      ok: true,
      results: [{ blob: new Blob([suivi.video as Uint8Array<ArrayBuffer>], { type: 'video/mp4' }) }],
      ...facture,
    };
  } catch (e) {
    return { ...mesures, ok: false, submitted, error: cause(e).message, code: 'panne' };
  } finally {
    signal.removeEventListener('abort', arreter);
  }
}
/** Seedance suit les mêmes étapes, avec un prix en crédits. */
export const seedance: typeof magi = (command, signal, progress, service = window.studio?.dreamina) =>
  magi(command, signal, progress, service);
