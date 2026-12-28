import { luminance } from './couleurs';
import { type Overlay, validOverlay } from './overlay';

/** Lettrages du titre posé par ClipClap. Aucun écran n’en propose plus le choix : un ancien film et une série mémorisée gardent le leur. */
const STYLES = ['classic', 'ice', 'fire'] as const;
export type Cover = {
  overlay?: Overlay;
  title: string;
  part: string;
  episode?: string;
  style?: (typeof STYLES)[number];
  badge?: 'long' | 'short' | 'full';
};
/** `idee` : mise en scène et lettrage voulus. `neuve` : ne pas repartir de l’affiche de la série. */
export type Thumbnail = Cover & { moment: string; refs: string[]; idee?: string; neuve?: boolean };
/** Une affiche peut réunir un groupe. Au-delà, les visages se mélangent et deviennent illisibles en vignette. */
export const PLANCHES_MAX = 4;
/** Affiches dessinées au premier épisode, une génération chacune. Au-delà, le choix ne vaut plus le quota. */
export const PROPOSITIONS_MAX = 3;

const number = (n: unknown) => typeof n === 'string' && (!n || /^[1-9]\d*$/.test(n));
export function validCover(v: Cover) {
  return (
    !!v &&
    typeof v.title === 'string' &&
    !!v.title.trim() &&
    (v.overlay === undefined || validOverlay(v.overlay, v.title)) &&
    number(v.part) &&
    (v.episode === undefined || number(v.episode)) &&
    (v.style === undefined || STYLES.includes(v.style)) &&
    (v.badge === undefined || v.badge === 'short' || v.badge === 'long' || (v.badge === 'full' && !v.part))
  );
}

export function validThumbnail(value: Thumbnail) {
  return (
    validCover(value) &&
    typeof value.moment === 'string' &&
    Array.isArray(value.refs) &&
    (value.idee === undefined || typeof value.idee === 'string') &&
    (value.neuve === undefined || typeof value.neuve === 'boolean') &&
    value.refs.length <= PLANCHES_MAX &&
    new Set(value.refs).size === value.refs.length &&
    value.refs.every((ref) => typeof ref === 'string' && ref.startsWith('char:'))
  );
}

export function badgeText({ episode, part, badge }: Cover) {
  const ep = episode ? 'ÉP. ' + episode : '';
  const suffix = badge === 'full' ? (ep ? 'COMPLET' : 'ÉPISODE COMPLET') : part ? (badge === 'short' ? 'P.' : 'PARTIE ') + part : '';
  return [ep, suffix].filter(Boolean).join(' · ');
}

export function nextCover(c: Cover, step: 'episode' | 'part'): Cover {
  const next = (n: string | undefined) => String(BigInt(n || '0') + 1n);
  return step === 'episode'
    ? { ...c, episode: next(c.episode), part: c.part ? '1' : '' }
    : { ...c, part: next(c.part), badge: c.badge === 'full' ? 'long' : c.badge };
}

/** Ce que ChatGPT doit écrire sur l’affiche, au caractère près : l’écran montre le texte de la demande. */
export function texteEcrit(cover: Cover) {
  const mention = badgeText(cover);
  return { titre: `« ${cover.title.trim()} »`, mention: mention && `« ${mention} »` };
}

/** Le modèle contient deux consignes : une affiche à inventer, puis la même affiche pour l’épisode suivant (`serie`). */
export function thumbnailPrompt(template: string, options: Thumbnail, serie = false) {
  const [affiche, suite = affiche] = template.split(/\r?\n---\r?\n/);
  const { titre, mention } = texteEcrit(options);
  const moment = options.moment.trim();
  const idee = options.idee?.trim();
  return [
    [
      `Titre à écrire : ${titre}`,
      mention ? `Mention à écrire : ${mention}` : 'Aucune mention.',
      moment && `${serie ? 'Variation' : 'Moment'} : ${moment}`,
      !serie && idee && `Idée d’affiche : ${idee}`,
    ]
      .filter(Boolean)
      .join('\n'),
    serie ? suite : affiche,
  ].join('\n\n');
}

export function coverError(cover: Cover) {
  if (!cover.title.trim()) return 'Écris le titre à afficher.';
  return validCover(cover) ? '' : 'Utilise des numéros entiers à partir de 1, sans zéro devant.';
}

export function coverFilename(options: Cover) {
  const title = Array.from(options.title.normalize().replace(/[^\p{L}\p{N} ._-]/gu, ''))
    .slice(0, 44)
    .join('')
    .trim();
  const badge = badgeText(options).replace(' · ', ' ').slice(0, 50);
  return ['Miniature', title, badge].filter(Boolean).join(' - ') + '.png';
}

export function coverSettings({ title, part, episode = '', style = 'classic', badge = 'long', overlay }: Cover): Cover {
  return { title, part, episode, style, badge, overlay };
}

/** Un même titre sous chaque lettrage dessiné par ChatGPT, puis posé simplement par ClipClap : les versions à comparer. */
export type Calque = { nom: string; overlay: Overlay };
export const memeCalque = (a?: Overlay, b?: Overlay) => JSON.stringify(a) === JSON.stringify(b);
export function rendus(cover: Cover, calques: Calque[]) {
  const serie = cover.overlay && !calques.some((c) => memeCalque(c.overlay, cover.overlay)) ? cover.overlay : undefined;
  return [
    // Le calque d’une série mémorisée n’a plus ses voisins, et un nouveau lot remplace l’ancien : le dessin choisi reste une version à part entière.
    ...[...(serie ? [{ nom: 'Titre gardé', overlay: serie }] : []), ...calques].map((c) => ({
      cle: `calque:${c.nom}`,
      nom: c.nom,
      cover: { ...cover, overlay: c.overlay } as Cover,
    })),
    { cle: 'simple', nom: 'Titre simple', cover: { ...cover, overlay: undefined } as Cover },
  ];
}
export function renduChoisi(cover: Cover, liste: ReturnType<typeof rendus>) {
  if (!cover.overlay) return 'simple';
  return liste.find((r) => r.cover.overlay && memeCalque(r.cover.overlay, cover.overlay))?.cle ?? '';
}

/** Départs d’idée : une phrase posée dans le champ, que le créateur garde, corrige ou efface. */
export const MISES_EN_SCENE = [
  { cle: 'visage', nom: 'Gros plan', phrase: 'Gros plan : un visage remplit l’affiche, émotion à fond.' },
  { cle: 'plongee', nom: 'Contre-plongée', phrase: 'Contre-plongée : le héros vu du sol, immense et menaçant.' },
  { cle: 'duel', nom: 'Duel', phrase: 'Duel : deux personnages face à face, une lumière entre eux.' },
  { cle: 'geant', nom: 'Géant', phrase: 'Un personnage géant se penche sur un tout petit décor.' },
  { cle: 'objet', nom: 'Objet démesuré', phrase: 'L’objet du mystère, démesuré, écrase les personnages.' },
  { cle: 'foule', nom: 'Foule', phrase: 'Une foule choquée entoure le personnage principal.' },
] as const;
const couleurs = [
  ['Turquoise', '#14c9c0'],
  ['Bleu', '#2f6bff'],
  ['Violet', '#8a3ffc'],
  ['Rose', '#ff4fa3'],
  ['Rouge', '#e5262b'],
  ['Orange', '#ff8a1f'],
  ['Or', '#e8b923'],
  ['Vert', '#25b34b'],
] as const;
export const COULEURS_AFFICHE = couleurs.map(([nom, teinte]) => ({ nom, teinte }));

/** La couleur de la série vit dans l’idée d’affiche : elle suit le film dans ses sauvegardes et le créateur peut la corriger. */
const PHRASE_COULEUR = /Couleur dominante : ([^.\n]*)\./;
const TEINTES = [
  [15, 'rouge'],
  [40, 'orange'],
  [70, 'jaune'],
  [165, 'vert'],
  [195, 'turquoise'],
  [250, 'bleu'],
  [290, 'violet'],
  [345, 'rose'],
  [360, 'rouge'],
] as const;
export const couleurValide = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const rvb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
/** ChatGPT suit mieux un nom, le code donne la nuance exacte. */
function nomCouleur(hex: string) {
  const connue = COULEURS_AFFICHE.find((c) => c.teinte === hex.toLowerCase());
  if (connue) return connue.nom.toLowerCase();
  const [r, v, b] = rvb(hex);
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  const ecart = max - min;
  if (ecart < 24) return max < 60 ? 'noir' : min > 200 ? 'blanc' : 'gris';
  const teinte = 60 * (max === r ? ((v - b) / ecart + 6) % 6 : max === v ? (b - r) / ecart + 2 : (r - v) / ecart + 4);
  return `${TEINTES.find(([fin]) => teinte < fin)?.[1]}${max < 120 ? ' sombre' : min > 150 ? ' pâle' : ''}`;
}
/** Couleur écrite dans l’idée, en code. Les idées d’avant le choix libre ne portent que son nom. */
export function couleurDe(idee = '') {
  const ecrite = idee.match(PHRASE_COULEUR)?.[1];
  return ecrite?.match(/#[0-9a-f]{6}\b/i)?.[0].toLowerCase() ?? COULEURS_AFFICHE.find((c) => c.nom.toLowerCase() === ecrite)?.teinte;
}
/** Remplace la couleur de l’idée, ou la retire. Une seule : deux couleurs dominantes se contrediraient. */
export function poserCouleur(idee: string, hex?: string) {
  const reste = idee
    .replace(PHRASE_COULEUR, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return [reste, hex && `Couleur dominante : ${nomCouleur(hex)} (${hex}).`].filter(Boolean).join(' ');
}
/** La coche posée sur une pastille se lit sur toutes les couleurs, du blanc au noir. */
export const cocheClaire = (hex: string) => luminance(rvb(hex).map((c) => c / 255)) < 0.18;

/** Pose une phrase dans l’idée, ou la retire. Une seule par famille : deux mises en scène se contrediraient. */
export function basculerPhrase(idee: string, phrase: string, famille: readonly { phrase: string }[]) {
  const reste = famille
    .reduce((texte, f) => texte.replace(f.phrase, ''), idee)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return idee.includes(phrase) ? reste : [reste, phrase].filter(Boolean).join(' ');
}

const mots = ({ lines }: Overlay) => lines.reduce((n, l) => n + (Number.isSafeInteger(l?.words) ? l.words : 0), 0);
/** Travail en cours du studio libre. Une valeur illisible est ignorée, jamais bloquante : seul un brouillon est en jeu. */
export function lireAtelier(valeur: unknown): { cover?: Cover; ambiance: string; calques: Calque[] } {
  const v = (valeur && typeof valeur === 'object' ? valeur : {}) as { cover?: Cover; ambiance?: unknown; calques?: unknown };
  const { cover } = v;
  // Un titre pas encore écrit est un brouillon normal. Le reste suit la règle des séries mémorisées.
  const lisible = !!cover && typeof cover.title === 'string' && validCover({ ...cover, title: cover.title.trim() ? cover.title : 'x' });
  const calques = Array.isArray(v.calques) ? (v.calques as Calque[]) : [];
  return {
    cover: lisible ? coverSettings(cover) : undefined,
    ambiance: typeof v.ambiance === 'string' ? v.ambiance : '',
    calques: calques.filter(
      (c) =>
        CALQUES.includes(c?.nom) &&
        Array.isArray(c.overlay?.lines) &&
        // Le nombre de mots dépend du titre du moment : `calques` (Atelier) le revérifie avant de proposer le dessin.
        validOverlay(
          c.overlay,
          Array(Math.min(60, Math.max(1, mots(c.overlay))))
            .fill('x')
            .join(' '),
        ),
    ),
  };
}
export const CALQUES = ['Cinéma', 'Pop', 'Mystère'];
