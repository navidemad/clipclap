import { whisperProgress } from './whisperProgress';

// Ce module tourne sans accès aux onglets ni à chrome.runtime.
// Seuls les poids du modèle sont téléchargés. Le PCM reste sur la machine.
const missingSize = 'Unable to determine content-length from response headers. Will expand buffer when needed.';

async function loadWhisper(base: string, model: string) {
  const tf = await import(/* @vite-ignore */ `${base}transformers.min.js`);
  tf.env.allowLocalModels = false;
  tf.env.backends.onnx.wasm.wasmPaths = base;
  tf.env.backends.onnx.wasm.numThreads = 1;
  const seen = new Map<string, number>();
  let lastMB = 0;
  // Transformers.js 3.8.1 sait lire un flux sans taille. Seul ce diagnostic
  // passe en debug, dans le worker dédié et pendant le chargement du modèle.
  const warn = console.warn;
  console.warn = (...args) => {
    if (args.length === 1 && args[0] === missingSize) console.debug(...args);
    else warn(...args);
  };
  try {
    return await tf.pipeline('automatic-speech-recognition', model, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p: { status: string; file: string; loaded: number }) => {
        if (p.status !== 'progress' || !Number.isFinite(p.loaded)) return;
        // Même événement depuis le cache. Les fichiers arrivent en parallèle et le total peut être inconnu.
        seen.set(p.file, p.loaded);
        const loadedMB = Math.floor([...seen.values()].reduce((sum, n) => sum + n, 0) / 1e6);
        if (loadedMB <= lastMB) return;
        lastMB = loadedMB;
        self.postMessage({ loadedMB });
      },
    });
  } finally {
    console.warn = warn;
  }
}

self.onmessage = async ({ data: { base, model, pcm, language, timestamps } }) => {
  try {
    const report = (status: string) => self.postMessage({ status });
    report('Chargement du modèle Whisper');
    const asr = await loadWhisper(base, model);
    const result = await asr(pcm, { language, task: 'transcribe', ...whisperProgress(pcm.length, report), return_timestamps: timestamps });
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
