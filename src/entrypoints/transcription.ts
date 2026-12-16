import { HZ, passages } from '@/lib/passages';
import { langues, QWEN } from '@/lib/platform/transcription';
import { decodeMono } from '@/lib/speech';

// Cette vue isolée décode le média. Seule la coquille choisit les fichiers et l'exécutable.
async function transcrire(v: NonNullable<Window['voix']>) {
  const { language, media } = await v.source();
  await v.progression('Lecture de la piste audio…');
  const pcm = await decodeMono(await (await fetch('/media/' + media)).blob());
  const parts = passages(pcm);
  const sourceCues = [];
  for (const [i, { start, end }] of parts.entries()) {
    const samples = pcm.subarray(start, end);
    if (!samples.some((x) => Math.abs(x) > 0.001)) continue;
    await v.progression(`Passage ${i + 1} sur ${parts.length}`);
    const text = await v.passage(samples.slice());
    if (text) sourceCues.push({ start: start / HZ, end: end / HZ, text });
  }
  if (!sourceCues.length) throw new Error('Aucune voix reconnue. Vérifie la langue ou colle le texte.');
  const transcript = sourceCues.map((c) => c.text).join('\n');
  await v.fin({ transcript, sourceCues, tsource: `${QWEN} · ${langues[language as keyof typeof langues]}` });
}
const voix = window.voix;
if (voix) void transcrire(voix).catch((e) => voix.fin(undefined, e.message).catch(() => {}));
