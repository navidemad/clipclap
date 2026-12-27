import { type Overlay, validOverlay } from './overlay';
export const styles = { classic: 'Classique', ice: 'Glacier', fire: 'Braise' };
export type Cover = {
  overlay?: Overlay;
  title: string;
  part: string;
  episode?: string;
  style?: keyof typeof styles;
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
    (v.style === undefined || (typeof v.style === 'string' && Object.hasOwn(styles, v.style))) &&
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

/** Le modèle contient deux consignes : une affiche à inventer, puis la même affiche pour l’épisode suivant (`serie`). */
export function thumbnailPrompt(template: string, options: Thumbnail, serie = false) {
  const [affiche, suite = affiche] = template.split(/\r?\n---\r?\n/);
  const mention = badgeText(options);
  const moment = options.moment.trim();
  const idee = options.idee?.trim();
  return [
    [
      `Titre à écrire : « ${options.title.trim()} »`,
      mention ? `Mention à écrire : « ${mention} »` : 'Aucune mention.',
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

/** Un même titre sous chacun de ses styles, puis sous chaque calque dessiné par ChatGPT : les versions à comparer. */
export type Calque = { nom: string; overlay: Overlay };
export const memeCalque = (a?: Overlay, b?: Overlay) => JSON.stringify(a) === JSON.stringify(b);
export function rendus(cover: Cover, calques: Calque[]) {
  const serie = cover.overlay && !calques.some((c) => memeCalque(c.overlay, cover.overlay)) ? cover.overlay : undefined;
  return [
    ...(Object.keys(styles) as (keyof typeof styles)[]).map((cle) => ({
      cle: cle as string,
      nom: styles[cle],
      cover: { ...cover, style: cle, overlay: undefined } as Cover,
    })),
    // Le calque d’une série mémorisée n’a plus ses voisins, et un nouveau lot remplace l’ancien : le dessin choisi reste une version à part entière.
    ...[...(serie ? [{ nom: 'Calque gardé', overlay: serie }] : []), ...calques].map((c) => ({
      cle: `calque:${c.nom}`,
      nom: c.nom,
      cover: { ...cover, overlay: c.overlay } as Cover,
    })),
  ];
}
export function renduChoisi(cover: Cover, liste: ReturnType<typeof rendus>) {
  if (!cover.overlay) return cover.style ?? 'classic';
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
export const COULEURS_AFFICHE = couleurs.map(([nom, teinte]) => ({ nom, teinte, phrase: `Couleur dominante : ${nom.toLowerCase()}.` }));

/** Pose une phrase dans l’idée, ou la retire. Une seule par famille : deux couleurs dominantes se contrediraient. */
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

/** Les autres films du studio qui ont une miniature : sur le vrai profil, l’affiche se lit au milieu d’eux. */
export function voisinsDuProfil(projets: { key: string; mini?: boolean; vignette?: string }[], film?: string) {
  return projets.filter((p) => p.mini && p.vignette && p.key !== `pkg:${film}`).map((p) => `/media/${p.vignette}`);
}
