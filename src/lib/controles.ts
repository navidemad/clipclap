import { corrigerPrompt } from './correction';
import type { Reviewed } from './quality';
import { type Avis, correctionImage } from './relecture';
import type { Timing } from './timing';

/** Une ligne de « À vérifier » : ce qui demande un geste, ce qui tourne, ce qui est bon. */
export interface Controle {
  ton: 'attention' | 'cours' | 'ok';
  texte: string;
}
type Calage = 'cale' | 'ecoute' | 'estime';

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const liste = new Intl.ListFormat('fr', { type: 'conjunction' });
/** « la scène 2 », « les scènes 2 et 5 » */
export const nomScenes = (ns: number[]) => `${ns.length > 1 ? 'les scènes' : 'la scène'} ${liste.format(ns.map(String))}`;

/** `scenes` : les scènes qui ont une réplique, avec l'état du calage de leurs sous-titres. */
export function controleSousTitres(scenes: { n: number; calage: Calage }[]): Controle {
  if (!scenes.length) return { ton: 'ok', texte: 'Aucun dialogue à caler' };
  if (scenes.some((s) => s.calage === 'ecoute')) return { ton: 'cours', texte: 'Sous-titres · écoute des voix en cours' };
  const estimees = scenes.filter((s) => s.calage === 'estime').map((s) => s.n);
  if (!estimees.length) return { ton: 'ok', texte: 'Sous-titres calés sur les voix' };
  if (estimees.length > 1 && estimees.length === scenes.length)
    return { ton: 'attention', texte: 'Sous-titres à vérifier · aucune voix repérée' };
  return {
    ton: 'attention',
    texte: `Sous-titres à vérifier · voix non repérée dans ${estimees.length === 1 ? 'la scène' : 'les scènes'} ${estimees.join(', ')}`,
  };
}

/** Un problème trouvé, avec ce que l’app propose. Rien ne s’applique sans clic. */
export interface Proposition {
  cle: string;
  nature: 'video' | 'image' | 'calage';
  n?: number;
  titre: string;
  constats: string[];
  /** Texte ajouté à la consigne avant de refaire. Sans lui, la nouvelle prise sortirait pareille. Vide pour un calage. */
  correction: string;
  /** Faux : l’alerte demande un regard avant tout. */
  sure: boolean;
}

/** Quand la mesure ne dit pas quoi changer : le contrôle local a échoué ou la vidéo est trop longue. */
const CORRECTION_GENERALE = 'Une image nette, des gestes menés jusqu’au bout et des voix bien audibles du début à la fin.';
/** Tout ce qui doit changer, l’avis de l’IA d’abord. Seul un texte que `corrigerPrompt` accepte entre dans une consigne.
    Un défaut décrit tel quel serait lu comme une demande : sans correction écrite, il est présenté comme à éviter. */
export function correctionVideo({ findings = [], report, dialogue }: Reviewed) {
  const entendu = dialogue?.speech || dialogue?.heard;
  const textes = [
    ...findings
      .filter((a) => a.avis !== 'ecartee')
      .map((a) => a.correction ?? `Éviter ce défaut de la prise précédente : ${a.detail.replace(/\s+/g, ' ')}`),
    ...(report?.corrections ?? []),
    ...(dialogue?.warning && entendu ? ['Chaque réplique est dite en entier, mot pour mot et dans l’ordre, d’une voix claire.'] : []),
  ];
  return (
    textes.reduce((acquis, texte) => {
      const ensemble = [acquis, texte].filter(Boolean).join(' ');
      return corrigerPrompt('', ensemble) ? ensemble : acquis;
    }, '') || CORRECTION_GENERALE
  );
}

/** Une proposition par vidéo signalée : ses alertes ont la même réponse, refaire ou garder. */
export function propositionsVideos(clips: Reviewed[]): Proposition[] {
  return clips.flatMap((clip) => {
    const constats = clip.url ? (clip.report?.warnings ?? []) : [];
    if (!constats.length) return [];
    return {
      cle: `video:${clip.n}`,
      nature: 'video' as const,
      n: clip.n,
      titre: `Scène ${clip.n} · ${clip.title}`,
      constats,
      correction: correctionVideo(clip),
      sure: !!clip.findings?.some((a) => a.avis !== 'ecartee') || !!clip.report?.refaire,
    };
  });
}

export function propositionImage(image: { out: string; label: string; n?: number }, avis?: Avis): Proposition | undefined {
  if (avis?.verdict !== 'refaire') return;
  return {
    cle: image.out,
    nature: 'image',
    n: image.n,
    titre: image.label,
    constats: [avis.raison],
    correction: correctionImage(avis) ?? '',
    sure: true,
  };
}

/** Sous un tiers de seconde, un sous-titre semble encore à l’heure. */
const ECART_VISIBLE = 0.3;
/** Plus grand décalage de départ entre deux calages. Un découpage différent se compare sur l’ensemble de la scène. */
export function ecartCalage(actuels: Timing[], proposes: Timing[]) {
  const departs =
    actuels.length === proposes.length
      ? actuels.map((t, i) => t.start - proposes[i].start)
      : [actuels[0].start - proposes[0].start, (actuels.at(-1)?.end ?? 0) - (proposes.at(-1)?.end ?? 0)];
  return Math.max(...departs.map(Math.abs));
}
export function propositionCalage(scenes: { n: number; ecart: number }[]): Proposition | undefined {
  const decalees = scenes.filter((s) => s.ecart >= ECART_VISIBLE);
  if (!decalees.length) return;
  const pire = Math.max(...decalees.map((s) => s.ecart))
    .toFixed(1)
    .replace('.', ',');
  return {
    cle: 'calage',
    nature: 'calage',
    titre: 'Sous-titres',
    constats: [`Le texte s’écarte de la voix dans ${nomScenes(decalees.map((s) => s.n))}, jusqu’à ${pire} s.`],
    correction: '',
    sure: true,
  };
}
export const scenesDecalees = <T extends { ecart: number }>(scenes: T[]) => scenes.filter((s) => s.ecart >= ECART_VISIBLE);

/** Ce qui est réparable d’abord, ce qui demande un regard ensuite. */
export const parUrgence = (propositions: Proposition[]) => propositions.toSorted((a, b) => Number(b.sure) - Number(a.sure));

/** Ce que l’IA et l’ordinateur ont encore à regarder. */
export interface Reste {
  videos: number;
  images: number;
  dialogues: number;
}
/** Une phrase : ce qui part, et chez qui. Le son ne quitte jamais l’ordinateur. */
export function annonceVerification({ videos, images, dialogues }: Reste, redacteur: string) {
  const envois = [
    ...(videos ? [`des vues des vidéos ${redacteur === 'ChatGPT' && images ? '' : 'à ChatGPT'}`.trim()] : []),
    ...(images ? [`les images à ${redacteur}`] : []),
  ];
  const locale = dialogues ? 'Les voix s’écoutent sur ton ordinateur.' : '';
  if (!envois.length) return locale;
  return [`L’IA envoie ${envois.join(' et ')}, avec ton abonnement.`, locale].filter(Boolean).join(' ');
}

/** Ce que les contrôles ont trouvé bon. Une vidéo jamais regardée n’est pas comptée. */
export function resumeVerification(clips: Reviewed[], images: number) {
  const vues = clips.filter((c) => c.url && c.findings && c.report && !c.report.warnings.length).length;
  const entendus = clips.filter((c) => c.url && c.dialogue && !c.dialogue.warning).length;
  const bons = [
    ...(vues ? [pluriel(vues, 'vidéo')] : []),
    ...(entendus ? [pluriel(entendus, 'dialogue')] : []),
    ...(images ? [pluriel(images, 'image')] : []),
  ];
  return bons.length ? `Rien à signaler sur ${liste.format(bons)}.` : '';
}

/** « Rien à vérifier » suppose que tout a été regardé, par l’IA comme par l’ordinateur. */
export function bilanVerification(points: number, enCours: boolean, reste: Reste): Controle | undefined {
  if (enCours) return { ton: 'cours', texte: 'Vérification en cours' };
  if (points) return { ton: 'attention', texte: `${pluriel(points, 'point')} à voir` };
  if (!reste.videos && !reste.images && !reste.dialogues) return { ton: 'ok', texte: 'Rien à vérifier' };
}
