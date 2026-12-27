import { corrigerPrompt } from './correction';
import type { Reviewed } from './quality';
import { qualitySummary } from './quality';
import type { Avis } from './relecture';
import type { Timing } from './timing';
import type { Alerte } from './visual';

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

/** Rien à dire sans dialogue audible : une vidéo muette relève du contrôle des vidéos. */
export function controleDialogues(clips: Reviewed[]): Controle | undefined {
  const audibles = clips.filter((c) => c.line && c.url && !c.report?.noAudioTrack);
  if (!audibles.length) return;
  const reecouter = audibles.filter((c) => c.dialogue?.warning).length;
  const ecouter = audibles.filter((c) => !c.dialogue).length;
  if (!reecouter && !ecouter) return { ton: 'ok', texte: 'Dialogues vérifiés' };
  if (!reecouter) return { ton: 'attention', texte: `${pluriel(ecouter, 'dialogue')} à écouter` };
  return { ton: 'attention', texte: `${pluriel(reecouter, 'dialogue')} à réécouter${ecouter ? ` · ${ecouter} à écouter` : ''}` };
}

export function controleVideos(clips: Reviewed[]): Controle {
  const { total, pending, flagged } = qualitySummary(clips);
  if (!total || pending) return { ton: 'cours', texte: 'Vidéos et raccords · analyse en cours' };
  if (flagged) return { ton: 'attention', texte: `${pluriel(flagged, 'vidéo')} à vérifier` };
  return { ton: 'ok', texte: 'Vidéos · aucune alerte technique' };
}

/** Un problème trouvé, avec ce que l’app propose. Rien ne s’applique sans clic. */
export interface Proposition {
  cle: string;
  nature: 'video' | 'image' | 'calage';
  n?: number;
  titre: string;
  constats: string[];
  conseil: string;
  /** Texte ajouté à la consigne avant de refaire la vidéo. */
  correction?: string;
  /** Faux : l’alerte demande un regard avant tout. Refaire reste possible, sans être conseillé. */
  sure: boolean;
}

/** Les mots de l’IA partent dans une consigne : seule une correction que `corrigerPrompt` accepte s’ajoute.
    Un défaut décrit tel quel serait lu comme une demande : sans correction écrite, il est présenté comme à éviter. */
export function correctionVisuelle(alertes: Alerte[] = []) {
  const textes = alertes
    .filter((a) => a.avis !== 'ecartee')
    .map((a) => a.correction ?? `Éviter ce défaut de la prise précédente : ${a.detail.replace(/\s+/g, ' ')}`);
  return [textes.join(' '), textes[0] ?? ''].find((texte) => corrigerPrompt('', texte));
}

function conseilVideo({ report, dialogue }: Reviewed, correction?: string) {
  if (correction) return { sure: true, conseil: `Refaire la vidéo en ajoutant à la consigne : «\u00a0${correction}\u00a0»` };
  if (report?.refaire) return { sure: true, conseil: 'Refaire la vidéo avec la même consigne.' };
  if (dialogue?.warning)
    return { sure: false, conseil: 'Écoute la scène. Si la voix dit bien ton texte, garde-la. Sinon, refais la vidéo.' };
  return { sure: false, conseil: 'Regarde la scène. Si rien ne te gêne, garde-la. Sinon, refais la vidéo.' };
}

/** Une proposition par vidéo signalée : ses alertes ont la même réponse, refaire ou garder. */
export function propositionsVideos(clips: Reviewed[]): Proposition[] {
  return clips.flatMap((clip) => {
    const constats = clip.url ? (clip.report?.warnings ?? []) : [];
    if (!constats.length) return [];
    const correction = correctionVisuelle(clip.findings);
    return {
      cle: `video:${clip.n}`,
      nature: 'video' as const,
      n: clip.n,
      titre: `Scène ${clip.n} · ${clip.title}`,
      constats,
      ...(correction && { correction }),
      ...conseilVideo(clip, correction),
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
    conseil: avis.correction ? `Refaire l’image en ajoutant à la consigne : «\u00a0${avis.correction}\u00a0»` : 'Refaire l’image.',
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
export function propositionCalage(scenes: { n: number; ecart: number; approximate: boolean }[]): Proposition | undefined {
  const decalees = scenes.filter((s) => s.ecart >= ECART_VISIBLE);
  if (!decalees.length) return;
  const pire = Math.max(...decalees.map((s) => s.ecart))
    .toFixed(1)
    .replace('.', ',');
  const approchees = decalees.filter((s) => s.approximate).map((s) => s.n);
  return {
    cle: 'calage',
    nature: 'calage',
    titre: 'Sous-titres',
    constats: [`Le texte s’écarte de la voix dans ${nomScenes(decalees.map((s) => s.n))}, jusqu’à ${pire} s.`],
    conseil: `Caler le texte sur la voix, sans changer un mot.${approchees.length ? ` Réécoute ensuite ${nomScenes(approchees)}.` : ''}`,
    sure: true,
  };
}
export const scenesDecalees = <T extends { ecart: number }>(scenes: T[]) => scenes.filter((s) => s.ecart >= ECART_VISIBLE);

/** Ce qui est réparable d’abord, ce qui demande un regard ensuite. */
export const parUrgence = (propositions: Proposition[]) => propositions.toSorted((a, b) => Number(b.sure) - Number(a.sure));

/** Ce que le bouton « Demander à l’IA de vérifier » a encore à regarder. */
export interface Reste {
  videos: number;
  images: number;
  dialogues: number;
}
const PAR_DEMANDE = 4;
/** Avant le clic : ce qui part, chez qui, et combien de demandes comptent dans l’abonnement. */
export function annonceVerification({ videos, images, dialogues }: Reste, redacteur: string) {
  const demandes = videos + Math.ceil(images / PAR_DEMANDE);
  const film = videos ? `${pluriel(videos, 'vidéo')} (16 vues par vidéo, jamais le son)` : '';
  const vues = images ? pluriel(images, 'image') : '';
  const envois =
    redacteur === 'ChatGPT'
      ? `${[film, vues].filter(Boolean).join(' et ')} à ChatGPT`
      : [film && `${film} à ChatGPT`, vues && `${vues} à ${redacteur}`].filter(Boolean).join(' et ');
  const phrases = demandes ? [`Envoie ${envois}, avec le texte des scènes : ${pluriel(demandes, 'demande')} sur ton abonnement.`] : [];
  if (dialogues)
    phrases.push(
      `${pluriel(dialogues, 'dialogue')} ${dialogues > 1 ? 's’écoutent' : 's’écoute'} sur ton ordinateur. La première écoute télécharge le modèle.`,
    );
  return phrases.join(' ');
}

/** Ce que les contrôles demandés ont trouvé bon. Une vidéo jamais regardée n’est pas comptée. */
export function resumeVerification(clips: Reviewed[], images: number) {
  const vues = clips.filter((c) => c.url && c.findings && c.report && !c.report.warnings.length).length;
  const entendus = clips.filter((c) => c.url && c.dialogue && !c.dialogue.warning).length;
  const bons = [
    ...(vues ? [pluriel(vues, 'vidéo')] : []),
    ...(entendus ? [pluriel(entendus, 'dialogue')] : []),
    ...(images ? [pluriel(images, 'image')] : []),
  ];
  return bons.length ? `Rien à signaler sur ${liste.format(bons)}` : '';
}

/** « Rien à vérifier » suppose que tout a été regardé, par l’IA comme par l’ordinateur. */
export function bilanVerification(points: number, enCours: boolean, reste: Reste): Controle | undefined {
  if (enCours) return { ton: 'cours', texte: 'Vérification en cours' };
  if (points) return { ton: 'attention', texte: `${pluriel(points, 'point')} à voir` };
  if (!reste.videos && !reste.images && !reste.dialogues) return { ton: 'ok', texte: 'Rien à vérifier' };
}
