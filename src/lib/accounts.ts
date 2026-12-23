import type { MoteurVideo, Writer } from './settings.svelte';
import { estHiggsfield, type Site } from './tabs';

export type Besoin = { site: Site; role: string; usage: string };

/** Ce qu'il faut relier pour aller du premier texte au dernier clip, selon l'IA d'écriture et le moteur vidéo choisis. */
export function besoinsDuFilm(writer: Writer, moteur: MoteurVideo): Besoin[] {
  const claude = writer === 'claude';
  return [
    ...(claude ? [{ site: 'claude' as const, role: 'Écriture', usage: 'Adapte l’histoire et rédige les scènes.' }] : []),
    {
      site: 'gpt',
      role: claude ? 'Images' : 'Écriture et images',
      usage: claude
        ? 'Dessine les personnages, les images et la miniature.'
        : 'Adapte l’histoire, rédige les scènes et dessine les images.',
    },
    {
      site: moteur,
      role: 'Vidéos',
      usage: estHiggsfield(moteur)
        ? 'Anime chaque scène. Payant à la seconde avec ta clé Higgsfield.'
        : 'Anime chaque scène. Compris dans ton abonnement.',
    },
  ];
}
