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
