/** `text` part à l’IA. `exemple` ne sert qu’à l’écran : la même robe volée, dite dans chaque ton. `ancien` n’est plus proposé. */
export const directions = [
  {
    id: 'france',
    label: 'Ancré en France',
    text: 'Situe l’histoire en France, avec des lieux reconnaissables et des expressions du quotidien.',
    exemple: '« Ma robe a disparu au marché d’Aligre, la veille du 14 Juillet ! »',
  },
  {
    id: 'trash',
    label: 'Dialogues trash et insultes',
    text: 'Utilise un langage cru et des insultes dans les disputes.',
    exemple: '« Rends-moi ma robe, espèce de voleuse minable ! »',
  },
  {
    id: 'drama',
    label: 'Encore plus de drama',
    text: 'Fais monter la tension entre les personnages à chaque scène.',
    exemple: '« Ma propre sœur m’a volé ma robe. Tu me le paieras. »',
  },
  {
    id: 'humour',
    label: 'Avec de l’humour',
    text: 'Ajoute des répliques drôles et des réactions décalées.',
    exemple: '« Ma robe a disparu… et pourquoi le chat porte du satin ? »',
  },
  {
    // Le metaprompt prévoit déjà un retournement dans chaque histoire.
    id: 'twist',
    ancien: true,
    label: 'Gros retournement final',
    text: 'Fais basculer le sens de l’histoire avec une révélation finale.',
    exemple: '« Cette robe ? C’est moi qui l’ai cachée, depuis le début. »',
  },
  {
    id: 'suite',
    label: 'À suivre',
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

type Ton = Extract<(typeof directions)[number], { exemple: string }>;
const tousTons = directions.filter((d): d is Ton => 'exemple' in d);
/** Les tons à cocher. La fin et les deux formats de durée ont leurs propres vignettes. */
export const tons = tousTons.filter((t) => !('ancien' in t));
/** Tons d’anciens brouillons : ils partent encore avec la demande, et restent à l’écran tant qu’on ne les retire pas. */
export const anciensTons = tousTons.filter((t) => 'ancien' in t);
export const estTon = (id: Direction) => tousTons.some((t) => t.id === id);
