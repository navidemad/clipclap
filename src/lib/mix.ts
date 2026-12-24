export interface Mix {
  font: number;
  marginV: number;
  outline: number;
  yellow: boolean;
  /** Mot par mot, avec la couleur du personnage ; sinon la phrase entière */
  mots: boolean;
  /** Couleurs choisies à la main, par nom de personnage normalisé. Les autres viennent des planches. */
  couleurs?: Record<string, string>;
  /** Retire les blancs avant la première voix et après la dernière. Absent : oui. */
  couper?: boolean;
}
export const defaultMix: Mix = { font: 10, marginV: 70, outline: 2, yellow: false, mots: true, couper: true };
/** Les films réglés avant les sous-titres mot par mot n'ont pas `mots` : ils prennent la nouvelle présentation.
    Les anciens réglages d'une musique intégrée (`music`, `volume`, `duck`, `fade`) sont ignorés : elle s'ajoute dans TikTok. */
export function checkedMix(value: Omit<Mix, 'mots'> & { mots?: boolean }): Mix {
  const { font, marginV, outline, yellow, mots = true, couleurs, couper = true } = value;
  if (
    ![9, 10, 11, 12, 13, 14].includes(font) ||
    ![60, 70, 85, 100, 120].includes(marginV) ||
    ![0.5, 1, 1.5, 2].includes(outline) ||
    (couleurs !== undefined &&
      (Object.prototype.toString.call(couleurs) !== '[object Object]' ||
        Object.keys(couleurs).length > 100 ||
        !Object.values(couleurs).every((c) => /^#[0-9a-f]{6}$/i.test(c)))) ||
    ![yellow, mots, couper].every((v) => typeof v === 'boolean')
  )
    throw new Error('Réglages de montage invalides. Vérifie les sous-titres.');
  return { font, marginV, outline, yellow, mots, ...(couleurs && { couleurs: { ...couleurs } }), couper };
}
/** Présentation des sous-titres à reprendre dans un nouveau film. Les couleurs restent propres à chaque film. */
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

/** Le style choisi, en une ligne : « Sous-titres blancs · Mot par mot · Taille Standard… ». */
export function styleSousTitres({ yellow, mots, font, outline, marginV }: Mix) {
  const nom = (choix: readonly (readonly [number, string])[], valeur: number) => choix.find(([n]) => n === valeur)?.[1];
  return [
    `Sous-titres ${yellow ? 'jaunes' : 'blancs'}`,
    mots ? 'Mot par mot' : 'Phrase entière',
    `Taille ${nom(fontChoices, font)}`,
    `Contour ${nom(outlineChoices, outline)}`,
    `Position ${nom(marginVChoices, marginV)}`,
  ].join(' · ');
}
