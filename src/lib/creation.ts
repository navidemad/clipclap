import { directions, estTon } from './adaptation';
import { exemplesCamera } from './camera';
import { characterStyle } from './characterStyles';
import type { Draft } from './draft.svelte';
import { catalogue } from './musiques';
import { nombreDeMots } from './recommandation';
import { ambiances } from './regie';
import { ENTETE_RETOURS, type RetourTikTok } from './retoursTikTok';
import { FILM_SCRIPT } from './sourceFilm';

/* La création est une suite d’écrans courts, une décision par écran. Le bandeau garde ses étapes :
   ces écrans sont des moments de Source (0), puis de Personnages (1), avant la proposition de l’IA (2 et 3). */

/** Ce que le créateur a sous la main. L’import d’un film ou d’un scénario est dans Réglages → Sauvegarde. */
export const departs = ['lien', 'video', 'idee', 'texte'] as const;
export type Depart = (typeof departs)[number];

export const ecrans = ['depart', 'source', 'personnages', 'ambiance', 'camera', 'duree', 'ton', 'demande', 'proposition'] as const;
export type Ecran = (typeof ecrans)[number];
export const nomsEcrans: Record<Ecran, string> = {
  depart: 'Point de départ',
  source: 'Source',
  personnages: 'Personnages',
  ambiance: 'Ambiance',
  camera: 'Caméra',
  duree: 'Durée',
  ton: 'Ton',
  demande: 'Demande',
  proposition: 'Adaptation',
};

/** Écrans d’avant le découpage, enregistrés dans des brouillons : chacun s’ouvre sur sa première moitié. */
const anciens: Record<string, Ecran> = { style: 'ambiance' };

type Brouillon = Pick<
  Draft,
  | 'ecran'
  | 'depart'
  | 'turns'
  | 'idea'
  | 'url'
  | 'transcript'
  | 'frames'
  | 'styleId'
  | 'ctype'
  | 'options'
  | 'cible'
  | 'regie'
  | 'changes'
  | 'bible'
>;

/** Écran où rouvrir un brouillon. Ceux d’avant ce découpage montraient tout sur une page : leurs choix se relisent dans la demande. */
export function ecranDe(d: Brouillon, enEcriture = false): Ecran {
  const ecran = d.ecran && (anciens[d.ecran] ?? d.ecran);
  if (ecran && ecrans.includes(ecran)) {
    if (ecran !== 'proposition' || d.turns.length || enEcriture) return ecran;
    // La demande a échoué avant la première réponse : on la retrouve prête à repartir.
    return 'demande';
  }
  if (d.turns.length || enEcriture) return 'proposition';
  if (d.idea == null && !d.url && !d.transcript && !d.frames.length) return 'depart';
  return d.styleId || d.ctype || d.options.length || d.cible || d.regie || d.changes ? 'demande' : 'source';
}

/** Point de départ d’un brouillon enregistré avant que l’app ne le retienne. */
export const departDe = (d: Brouillon): Depart =>
  d.idea != null ? 'idee' : d.depart && d.depart !== 'idee' ? d.depart : d.url ? 'lien' : d.frames.length ? 'video' : 'texte';

/** Étape du bandeau (`stages`, filmSteps.ts) à laquelle un écran appartient. */
export const stadeDe = (e: Ecran) => (e === 'depart' || e === 'source' ? 0 : e === 'proposition' ? 2 : 1);

/** Les écrans à parcourir. Un épisode de série a déjà ses personnages : ils restent modifiables depuis la demande. */
export const parcoursDe = (d: Pick<Brouillon, 'bible'>): Ecran[] =>
  ecrans.filter((e) => e !== 'depart' && e !== 'proposition' && !(d.bible && e === 'personnages'));

export function suivant(e: Ecran, d: Pick<Brouillon, 'bible'>): Ecran | undefined {
  return parcoursDe(d).find((x) => ecrans.indexOf(x) > ecrans.indexOf(e));
}
/** Revenir au point de départ n’a de sens qu’avant une proposition, et jamais pour la suite d’une série. */
export function precedent(e: Ecran, d: Pick<Brouillon, 'bible' | 'turns'>): Ecran | undefined {
  if (e === 'source') return d.bible || d.turns.length ? undefined : 'depart';
  return parcoursDe(d).findLast((x) => ecrans.indexOf(x) < ecrans.indexOf(e));
}

export function enTete(e: Ecran, s: { depart: Depart; video: boolean; writer: string; serie?: boolean }): { title: string; sub: string } {
  if (e === 'personnages')
    return { title: 'Choisis tes personnages', sub: 'Prends un style ou décris le tien. Sans choix, ce seront des fruits humanoïdes.' };
  if (e === 'ambiance')
    return { title: 'Choisis l’ambiance', sub: 'La lumière et les couleurs de toutes les scènes. Tes personnages gardent les leurs.' };
  if (e === 'camera') return { title: 'Choisis la caméra', sub: 'Chaque exemple montre le même plan, au début, au milieu et à la fin.' };
  if (e === 'duree')
    return { title: 'Choisis la durée', sub: 'Toujours plus d’une minute : TikTok ne rémunère pas les vidéos plus courtes.' };
  if (e === 'ton')
    return {
      title: s.serie ? 'Choisis le ton' : 'Choisis le ton et la fin',
      sub: 'Chaque exemple raconte la même histoire, une robe volée.',
    };
  if (e === 'demande') return { title: 'Vérifie ta demande', sub: `Rien ne part vers ${s.writer} avant ton clic.` };
  if (s.serie) return { title: 'Raconte la suite', sub: 'Dis ce qui arrive dans cet épisode. La bible de la série garde le reste.' };
  if (s.depart === 'idee') return { title: 'Décris ton idée', sub: 'Qui veut quoi ? Qu’est-ce qui l’en empêche ? Une phrase suffit.' };
  if (s.video)
    return {
      title: s.depart === 'lien' ? 'Vérifie la vidéo TikTok' : 'Vérifie ta vidéo',
      sub: 'Relis ce qui se dit et regarde les images clés, puis continue.',
    };
  if (s.depart === 'lien') return { title: 'Colle le lien TikTok', sub: 'ClipClap récupère la vidéo, six images clés et ce qui se dit.' };
  if (s.depart === 'video') return { title: 'Dépose ta vidéo', sub: 'ClipClap en tire six images clés et ce qui se dit.' };
  return { title: 'Colle les dialogues', sub: 'Une réplique par ligne suffit, dans l’ordre de la vidéo.' };
}

export interface Choix {
  nom: string;
  valeur: string;
  detail?: string;
  image?: string;
  /** Écran où changer ce choix. */
  ecran?: Ecran;
  /** Réglage d’un ancien brouillon ou piste du Radar, sans écran à lui : il part avec la demande et se retire ici. */
  retrait?: Retrait;
}
export type Retrait = 'roles' | 'precision' | 'radar';
/** Sans ton coché, l’histoire garde le sien. */
export const tonLibre = (d: Pick<Draft, 'idea'>) => (d.idea != null ? 'Selon ton idée' : 'Fidèle à la source');

/** Le metaprompt impose un cliffhanger dans quelques cas, même sans l’option « À suivre » : l’écran et la demande le disent. */
export const saufSuspens = (idee: boolean) =>
  idee ? 'Sauf si ton idée annonce une suite.' : 'Sauf si ta source finit en suspens ou s’annonce en plusieurs parties.';

/** Ce que le créateur a décidé, dans l’ordre des écrans. Un choix laissé libre dit ce que l’app fera. */
export function choixDe(d: Draft, retours: RetourTikTok[] = []): Choix[] {
  const style = characterStyle(d.styleId);
  const mots = nombreDeMots(d.transcript);
  const roles = d.regie?.roles ?? [];
  const son = catalogue.find((s) => s.id === d.pistesRadar?.musique);
  const formats = directions.filter((o) => d.options.includes(o.id));
  const duree = formats.find((o) => o.id === 'courte' || o.id === 'longue');
  const tons = formats.filter((o) => estTon(o.id));
  const source =
    d.idea != null
      ? d.bible
        ? `${d.bible.nom} · Épisode ${d.bible.episode}`
        : 'Ton idée'
      : d.tsource === FILM_SCRIPT
        ? 'Scénario d’un film'
        : d.author
          ? `Vidéo de @${d.author}`
          : d.url
            ? 'Vidéo TikTok'
            : d.frames.length
              ? 'Ta vidéo'
              : 'Tes dialogues';
  return [
    {
      ecran: 'source',
      nom: 'Source',
      valeur: source,
      detail:
        d.idea != null
          ? d.idea.trim()
          : [
              d.duration && `${d.duration} s`,
              mots ? `${mots} mots de dialogue` : 'Sans dialogue',
              d.useFrames && d.frames.length && `${d.frames.length} images clés`,
            ]
              .filter(Boolean)
              .join(' · '),
      image: d.idea == null ? d.frames[0]?.data : undefined,
    },
    {
      ecran: 'personnages',
      nom: 'Personnages',
      valeur: style?.label || d.ctype.trim() || 'Fruits humanoïdes',
      detail: !style && !d.ctype.trim() ? 'Choix par défaut' : undefined,
      image: style?.image,
    },
    {
      ecran: 'ambiance',
      nom: 'Ambiance',
      valeur: d.regie?.ambiance ?? 'Automatique',
      detail: d.regie?.ambiance ? undefined : 'L’IA choisit la lumière',
      image: ambiances.find((a) => a.nom === d.regie?.ambiance)?.image,
    },
    {
      ecran: 'camera',
      nom: 'Caméra',
      valeur: d.regie?.camera ?? 'Automatique',
      detail: d.regie?.camera ? exemplesCamera[d.regie.camera].effet : 'L’IA suit le rythme de chaque scène',
    },
    {
      ecran: 'duree',
      nom: 'Durée',
      valeur: d.cible ? `${d.cible} s` : (duree?.label ?? 'Automatique · 70 à 80 s'),
    },
    {
      ecran: 'ton',
      nom: 'Ton',
      valeur: tons.length ? tons.map((o) => o.label).join(' · ') : tonLibre(d),
    },
    // Un épisode finit toujours sur une question : rien à choisir, donc rien à modifier.
    d.bible
      ? { nom: 'Fin', valeur: 'À suivre', detail: 'Un épisode de série finit sur une question' }
      : d.options.includes('suite')
        ? { ecran: 'ton', nom: 'Fin', valeur: 'À suivre' }
        : { ecran: 'ton', nom: 'Fin', valeur: 'Histoire complète', detail: saufSuspens(d.idea != null) },
    ...(roles.length
      ? [
          {
            nom: 'Rôles à part',
            valeur: roles.map((r) => r.nom).join(', '),
            detail: roles
              .flatMap((r) => [characterStyle(r.styleId)?.label, r.accent, r.debit && `débit ${r.debit.toLowerCase()}`])
              .filter(Boolean)
              .join(' · '),
            retrait: 'roles' as const,
          },
        ]
      : []),
    ...(d.changes.trim() ? [{ nom: 'Précision', valeur: d.changes.trim(), retrait: 'precision' as const }] : []),
    // Une fois la demande partie, un nouveau relevé change les chiffres : seul ce qui est parti compte.
    ...(d.turns[0]?.text.includes(ENTETE_RETOURS) ? [{ nom: 'Chiffres TikTok', valeur: 'Envoyés avec ta demande' }] : []),
    ...(retours.length && !d.sansRetours && !d.turns.length
      ? [
          {
            ecran: 'source' as const,
            nom: 'Chiffres TikTok',
            valeur: retours.map((r) => `Épisode ${r.episode}`).join(' · '),
            detail: [...new Set(retours.flatMap((r) => [...r.garder, ...r.essayer]))].join(' ') || 'Résultats habituels, rien à changer',
          },
        ]
      : []),
    ...(d.pistesRadar?.actions.length
      ? [
          {
            nom: 'Pistes du Radar',
            valeur: d.pistesRadar.actions.join(' '),
            detail: son && `Suggestion pour TikTok · ${son.titre}`,
            retrait: 'radar' as const,
          },
        ]
      : []),
  ];
}
