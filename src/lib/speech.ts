import { envelope } from './audioCues';
import { SAMPLE_RATE } from './whisperProgress';

export interface Recognition {
  text: string;
  levels?: number[];
  chunks?: { text: string; timestamp: [number, number | null] }[];
}
export const BASE_MODEL = 'onnx-community/whisper-base';

export async function recognize(
  blob: Blob,
  progress: (status: string) => void,
  options: { language?: string; model?: string; timestamps?: boolean; signal: AbortSignal; onModelLoad?: (mb: number) => void },
) {
  const { language = 'french', model = BASE_MODEL, timestamps = false, signal } = options;
  signal.throwIfAborted();
  progress('Lecture de la piste audio…');
  const pcm = await decodeMono(blob);
  signal.throwIfAborted();
  const levels = timestamps && pcm.length <= SAMPLE_RATE * 60 ? envelope(pcm) : undefined;
  const worker = new Worker(new URL('./asr.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<Recognition>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('Transcription arrêtée')), { once: true });
      worker.onerror = () => reject(new Error('Transcription indisponible. Redémarre le Studio.'));
      worker.onmessage = ({ data }) => {
        if (signal.aborted) return;
        if (data.loadedMB != null) {
          if (options.onModelLoad) options.onModelLoad(data.loadedMB);
          else progress(`Chargement du modèle Whisper · ${data.loadedMB} Mo lus`);
        } else if (data.status) progress(data.status);
        else if (data.error)
          reject(new Error('Transcription impossible. Vérifie la connexion pour le premier téléchargement ou colle le texte.'));
        else resolve(levels ? { ...data.result, levels } : data.result);
      };
      worker.postMessage({ base: new URL('/lib/', location.href).href, pcm, language, model, timestamps }, [pcm.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

export async function decodeMono(blob: Blob) {
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error('Son illisible. Vérifie la piste audio de la vidéo.');
  } finally {
    await ctx.close();
  }
  const pcm = new Float32Array(audio.length);
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const channel = audio.getChannelData(ch);
    for (let i = 0; i < pcm.length; i++) pcm[i] += channel[i] / audio.numberOfChannels;
  }
  return pcm;
}
