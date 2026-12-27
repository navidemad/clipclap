export const directions = [
  {
    id: 'france',
    label: 'Ancré en France',
    text: 'Situe l’histoire en France, avec des lieux reconnaissables et des expressions du quotidien.',
  },
  { id: 'trash', label: 'Dialogues trash et insultes', text: 'Utilise un langage cru et des insultes dans les disputes.' },
  { id: 'drama', label: 'Encore plus de drama', text: 'Fais monter la tension entre les personnages à chaque scène.' },
  { id: 'humour', label: 'Avec de l’humour', text: 'Ajoute des répliques drôles et des réactions décalées.' },
  { id: 'twist', label: 'Gros retournement final', text: 'Fais basculer le sens de l’histoire avec une révélation finale.' },
  {
    id: 'suite',
    label: 'Fin pour une partie 2',
    text: 'Termine par un cliffhanger pour une partie 2. Règle d’abord le conflit de cet épisode, puis laisse une seule question en suspens, claire et plus grave, et coupe juste avant la réponse.',
  },
  { id: 'courte', label: 'Version courte · 18 s', text: 'Prévois exactement trois scènes de six secondes chacune.' },
  { id: 'longue', label: 'Version longue · 90 à 110 s', text: 'Développe les scènes pour que la vidéo dure de 90 à 110 secondes.' },
] as const;
export type Direction = (typeof directions)[number]['id'];

export function instructions(options: Direction[] = []) {
  return directions
    .filter(({ id }) => options.includes(id))
    .map(({ text }) => text)
    .join('\n');
}
