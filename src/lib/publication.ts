/** Texte à coller dans TikTok. ClipClap ne publie rien. */
export interface Publication {
  description: string;
  /** Sans #. */
  hashtags: string[];
  /** Corrigé à la main : une réécriture demande l’accord. */
  modifie?: true;
}
const HASHTAGS_MAX = 5;
const DESCRIPTION_MAX = 2000;

/** Lit « #garage, mécano #Garage » comme deux hashtags. Un mot sans # compte aussi. */
export function lireHashtags(texte: string) {
  const mots = texte.match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
  const premier = (mot: string, i: number) => mots.findIndex((m) => m.toLowerCase() === mot.toLowerCase()) === i;
  return mots.filter(premier).slice(0, HASHTAGS_MAX);
}
export const ecrireHashtags = (hashtags: string[]) => hashtags.map((h) => `#${h}`).join(' ');
/** TikTok n’a qu’un champ : les hashtags suivent la description. */
export const textePublication = ({ description, hashtags }: Publication) =>
  [description.trim(), ecrireHashtags(hashtags)].filter(Boolean).join('\n\n');

export function publicationValide(value: unknown): value is Publication {
  const p = value as Publication;
  return (
    typeof p?.description === 'string' &&
    p.description.length <= DESCRIPTION_MAX &&
    Array.isArray(p.hashtags) &&
    p.hashtags.length <= HASHTAGS_MAX &&
    p.hashtags.every((h) => typeof h === 'string' && h.length <= 100 && lireHashtags(h)[0] === h)
  );
}

export function lirePublication(reponse: string): Publication {
  const illisible = new Error('Texte reçu illisible. Relance l’écriture ou écris-le toi-même.');
  let recu: { description?: unknown; hashtags?: unknown };
  try {
    recu = JSON.parse(reponse.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw illisible;
  }
  if (typeof recu?.description !== 'string' || !Array.isArray(recu.hashtags)) throw illisible;
  // « Pour toi » reçu en deux mots reste un seul hashtag.
  const hashtags = lireHashtags(recu.hashtags.map((h) => String(h).replace(/[^\p{L}\p{M}\p{N}_]+/gu, '')).join(' '));
  const publication = { description: recu.description.trim(), hashtags };
  if (!publication.description || !hashtags.length || !publicationValide(publication)) throw illisible;
  return publication;
}
