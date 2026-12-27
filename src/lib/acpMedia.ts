import { acp } from './acp';
import { codeDe } from './erreurs';
import { errText } from './util';

export interface JobFile {
  name: string;
  data: string;
}
type Command =
  | { cmd: 'collect'; requestId: string }
  | { cmd: 'run'; requestId: string; prompt: string; files: JobFile[]; timeout: number; duration?: number };
export const codex = mediaAgent('codex');
export const grok = mediaAgent('grok');

function mediaAgent(agent: 'codex' | 'grok') {
  return async (command: Command, signal: AbortSignal, progress?: (stage: 'sent' | 'receiving', limiteImages?: number) => void) => {
    let submitted = false;
    let receiving = false;
    try {
      if (agent === 'grok' && command.cmd === 'run') {
        if (!command.duration || !Number.isInteger(command.duration) || command.duration < 1 || command.duration > 15)
          throw new Error('Choisis une durée de 1 à 15 secondes pour Grok Build.');
        if (command.files.length > 15)
          throw new Error(
            'Trop de personnages dans cette scène pour Grok Build. Retires-en dans le scénario ou ajoute la vidéo à la main.',
          );
      }
      const action =
        command.cmd === 'collect'
          ? { collect: command.requestId }
          : {
              id: command.requestId,
              ...(agent === 'grok' && { duration: command.duration }),
              text: command.prompt,
              images: command.files.map((f) => f.data),
            };
      const { data, limiteImages } = await acp(agent, action, {
        signal,
        timeout: command.cmd === 'collect' ? 30000 : command.timeout,
        started: (_, limite) => {
          submitted = true;
          if (limite === undefined) progress?.('sent');
          else progress?.('sent', limite);
        },
        part: () => {
          if (!receiving) progress?.('receiving');
          receiving = true;
        },
      });
      if (agent === 'grok') return { ok: true as const, results: [{ url: `data:video/mp4;base64,${data}` }] };
      if (!data.startsWith('iVBORw0KGgo'))
        throw new Error('Image Codex illisible. Récupère le résultat ou ajoute le fichier manuellement.');
      return {
        ok: true as const,
        ...(limiteImages !== undefined && { limiteImages }),
        results: [{ url: `data:image/png;base64,${data}` }],
      };
    } catch (e) {
      return { ok: false as const, submitted, error: errText(e), code: codeDe(e) };
    }
  };
}
