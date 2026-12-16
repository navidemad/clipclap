import { langues } from '@/lib/platform/transcription';
import { recognize } from '@/lib/speech';

// Seule cette vue décode la source. Aucun accès aux projets ni aux outils de génération.
async function transcrire(v: NonNullable<Window['voix']>) {
  const { model, language, media } = await v.source();
  const reponse = await fetch('/media/' + media);
  if (!reponse.ok) throw new Error('Rouvre la vidéo avant de réessayer.');
  const resultat = await recognize(await reponse.blob(), (stage) => void v.progression(stage), {
    signal: new AbortController().signal,
    timestamps: true,
    model,
    language,
    onModelLoad: (mb) => void v.progression('Chargement du modèle Whisper', mb),
  });
  const transcript = resultat.text?.trim();
  if (!transcript) throw new Error('Aucune voix reconnue. Vérifie la langue ou colle le texte.');
  const sourceCues = resultat.chunks?.flatMap(({ text, timestamp: [start, end] }) =>
    text.trim() && Number.isFinite(start) && start >= 0 && end !== null && Number.isFinite(end) && end > start
      ? [{ text: text.trim(), start, end }]
      : [],
  );
  const lang = langues[language as keyof typeof langues];
  await v.fin({ transcript, sourceCues, tsource: `Whisper local (${model.split('/').pop()}, ${lang})` });
}
const voix = window.voix;
if (voix) void transcrire(voix).catch((e) => voix.fin(undefined, e.message).catch(() => {}));
