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
export type Thumbnail = Cover & { moment: string; refs: string[] };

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
    value.refs.length <= 2 &&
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

export function thumbnailPrompt(template: string, { moment }: Thumbnail) {
  return moment.trim() ? `Moment à illustrer : ${moment.trim()}\n\n${template}` : template;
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
