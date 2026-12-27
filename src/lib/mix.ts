export interface Mix {
  font: number;
  marginV: number;
  outline: number;
  yellow: boolean;
  /** Mot par mot, avec la couleur du personnage ; sinon la phrase entière */
  mots: boolean;
  /** Couleurs choisies à la main, par nom de personnage normalisé. Les autres viennent des planches. */
  couleurs?: Record<string, string>;
  /** Position propre à une scène, par numéro de scène, quand le texte cacherait un visage ou un objet. Les autres suivent `marginV`. */
  positions?: Record<string, number>;
  /** Retire les blancs avant la première voix et après la dernière. Absent : oui. */
  couper?: boolean;
}
export const defaultMix: Mix = { font: 10, marginV: 70, outline: 2, yellow: false, mots: true, couper: true };
const MARGES = [60, 70, 85, 100, 120];
const table = (v: unknown, max: number): v is Record<string, unknown> =>
  Object.prototype.toString.call(v) === '[object Object]' && Object.keys(v as object).length <= max;
/** Les films réglés avant les sous-titres mot par mot n'ont pas `mots` : ils prennent la nouvelle présentation.
    Les anciens réglages d'une musique intégrée (`music`, `volume`, `duck`, `fade`) sont ignorés : elle s'ajoute dans TikTok. */
export function checkedMix(value: Omit<Mix, 'mots'> & { mots?: boolean }): Mix {
  const { font, marginV, outline, yellow, mots = true, couleurs, positions, couper = true } = value;
  if (
    ![9, 10, 11, 12, 13, 14].includes(font) ||
    !MARGES.includes(marginV) ||
    ![0.5, 1, 1.5, 2].includes(outline) ||
    (couleurs !== undefined && (!table(couleurs, 100) || !Object.values(couleurs).every((c) => /^#[0-9a-f]{6}$/i.test(c)))) ||
    (positions !== undefined &&
      (!table(positions, 500) || !Object.entries(positions).every(([n, marge]) => /^\d{1,4}$/.test(n) && MARGES.includes(marge)))) ||
    ![yellow, mots, couper].every((v) => typeof v === 'boolean')
  )
    throw new Error('Réglages de montage invalides. Vérifie les sous-titres.');
  return {
    font,
    marginV,
    outline,
    yellow,
    mots,
    ...(couleurs && { couleurs: { ...couleurs } }),
    ...(positions && Object.keys(positions).length && { positions: { ...positions } }),
    couper,
  };
}
/** Hauteur des sous-titres d'une scène : la sienne, sinon celle du film. */
export const margeScene = ({ marginV, positions }: Pick<Mix, 'marginV' | 'positions'>, n?: number) => positions?.[n ?? ''] ?? marginV;
/** Un SRT n'a qu'une position pour tout le film : une scène déplacée passe par le fichier ASS, même en phrases entières. */
export const enAss = ({ mots, positions }: Pick<Mix, 'mots' | 'positions'>) => mots || !!positions;
/** Présentation des sous-titres à reprendre dans un nouveau film. Couleurs et positions de scène restent propres à chaque film. */
export function styleRepris({ font, marginV, outline, yellow, mots }: Mix) {
  return checkedMix({ ...defaultMix, font, marginV, outline, yellow, mots });
}

export const fontChoices = [
  [9, 'Petit'],
  [10, 'Standard'],
  [11, 'Moyen'],
  [12, 'Grand'],
  [13, 'Très grand'],
  [14, 'Maximum'],
] as const;

export const marginVChoices = [
  [60, 'Bas'],
  [70, 'Standard'],
  [85, 'Relevés'],
  [100, 'Plus haut'],
  [120, 'Centre'],
] as const;

export const outlineChoices = [
  [0.5, 'Très fin'],
  [1, 'Fin'],
  [1.5, 'Normal'],
  [2, 'Épais'],
] as const;

/** Valeurs montrées en vignettes : assez éloignées pour se distinguer à l’œil. */
export const taillesMontrees = [9, 10, 12, 14];
export const contoursMontres = [1, 1.5, 2];
/** Un film réglé sur une valeur qui n’est plus montrée la garde, et la voit parmi les autres : rien ne change sans un clic. */
export const choixMontres = <T extends readonly (readonly [number, string])[]>(choix: T, montres: number[], actuel: number): T[number][] =>
  choix.filter(([n]) => montres.includes(n) || n === actuel);

/** « scène 2 », « scènes 2 et 5 » */
export const scenesNommees = (n: string[]) =>
  n.length > 1 ? `scènes ${n.slice(0, -1).join(', ')} et ${n[n.length - 1]}` : `scène ${n[0]}`;

/** Le style choisi, en une ligne : « Sous-titres blancs · Mot par mot · Taille Standard… ». */
export function styleSousTitres({ yellow, mots, font, outline, marginV, positions }: Mix) {
  const deplacees = Object.keys(positions ?? {});
  const nom = (choix: readonly (readonly [number, string])[], valeur: number) => choix.find(([n]) => n === valeur)?.[1];
  return [
    `Sous-titres ${yellow ? 'jaunes' : 'blancs'}`,
    mots ? 'Mot par mot' : 'Phrase entière',
    `Taille ${nom(fontChoices, font)}`,
    `Contour ${nom(outlineChoices, outline)}`,
    `Position ${nom(marginVChoices, marginV)}${deplacees.length ? `, sauf ${scenesNommees(deplacees)}` : ''}`,
  ].join(' · ');
}
