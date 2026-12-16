export const SAMPLE_RATE = 16000;
const chunk = 30;
const stride = 5;

/** Transformers.js 3.8.1 avance de 20 s entre deux fenêtres de 30 s.
 * Le moteur appelle put pour chaque jeton et end une fois par passage. */
export function whisperProgress(samples: number, report: (stage: string) => void) {
  const step = (chunk - 2 * stride) * SAMPLE_RATE;
  const count = 1 + Math.max(0, Math.ceil((samples - chunk * SAMPLE_RATE) / step));
  const duration = Math.max(1, Math.round(samples / SAMPLE_RATE));
  let current = 1;
  const announce = () => report(`Passage ${current} sur ${count} · ${duration} s de son au total`);
  announce();
  return {
    chunk_length_s: chunk,
    stride_length_s: stride,
    streamer: {
      put() {
        // Les mots d’un passage peuvent encore changer au raccord avec le suivant.
      },
      end() {
        current++;
        if (current <= count) announce();
        else report('Finalisation du texte…');
      },
    },
  };
}
