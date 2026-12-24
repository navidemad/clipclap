import { type Char, cap, norm, type Package } from './parse';
import { sceneReview } from './sceneReview';

/** Une vidéo reçue ou gardée dans les prises : corriger la réplique ne changerait plus ce qu’on entend. */
export const TEXTE_FIGE = 'Une vidéo existe déjà pour cette scène. Son texte est figé.';

/** Personnages et scènes de la page Histoire. Une réplique sans voix reconnue n’est attribuée à personne. */
export function histoire({ chars, scenes }: Pick<Package, 'chars' | 'scenes'>) {
  const lues = scenes.map((scene) => ({ scene, ...sceneReview(scene, chars) }));
  const dites = lues.flatMap(({ lines }) => lines);
  const personnages = chars.map((char: Char) => {
    const nom = cap(char.name);
    return { nom, char, out: `char:${norm(char.name)}`, repliques: dites.filter(({ name }) => name === nom).length };
  });
  return { personnages, scenes: lues };
}

/** Raison qui bloque toutes les scènes parlées à la fois : elle se dit une fois en tête, pas sur chaque carte. */
export function verrouCommun(verrous: (string | undefined)[]) {
  const [raison] = verrous;
  if (!raison || verrous.some((v) => v !== raison)) return '';
  if (raison !== TEXTE_FIGE) return `Tu pourras corriger les répliques plus tard. ${raison}`;
  return verrous.length > 1 ? 'Les vidéos existent déjà : le texte des répliques est figé.' : raison;
}
