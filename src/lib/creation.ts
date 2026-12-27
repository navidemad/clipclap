import { directions } from './adaptation';
import { characterStyle } from './characterStyles';
import type { Draft } from './draft.svelte';
import { nombreDeMots } from './recommandation';
import { ambiances } from './regie';
import { FILM_SCRIPT } from './sourceFilm';

/* La création est une suite d’écrans courts, une décision par écran. Le bandeau garde ses étapes :
   ces écrans sont des moments de Source (0), puis de Personnages (1), avant la proposition de l’IA (2 et 3). */

/** Ce que le créateur a sous la main. « Importer un film ou un scénario » ouvre l’import et ne crée pas de brouillon. */
export const departs = ['lien', 'video', 'idee', 'texte'] as const;
export type Depart = (typeof departs)[number];

export const ecrans = ['depart', 'source', 'personnages', 'style', 'duree', 'demande', 'proposition'] as const;
export type Ecran = (typeof ecrans)[number];
export const nomsEcrans: Record<Ecran, string> = {
  depart: 'Point de départ',
  source: 'Source',
  personnages: 'Personnages',
  style: 'Style',
  duree: 'Durée et ton',
  demande: 'Demande',
  proposition: 'Adaptation',
};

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
  if (d.ecran && ecrans.includes(d.ecran)) {
    if (d.ecran !== 'proposition' || d.turns.length || enEcriture) return d.ecran;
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

export function enTete(e: Ecran, s: { depart: Depart; video: boolean; writer: string }): { title: string; sub: string } {
  if (e === 'personnages')
    return { title: 'Choisis tes personnages', sub: 'Prends un style ou décris le tien. Sans choix, ce seront des fruits humanoïdes.' };
  if (e === 'style')
    return { title: 'Choisis l’ambiance et la caméra', sub: `Sans choix, ${s.writer} les accorde à ton histoire, scène par scène.` };
  if (e === 'duree')
    return {
      title: 'Choisis la durée et le ton',
      sub: 'La durée décide du nombre de vidéos à générer. Le ton change les dialogues et la fin.',
    };
  if (e === 'demande') return { title: 'Vérifie ta demande', sub: `Rien ne part vers ${s.writer} avant ton clic.` };
  if (s.depart === 'idee') return { title: 'Décris ton idée', sub: 'Qui veut quoi ? Qu’est-ce qui l’en empêche ? Une phrase suffit.' };
  if (s.video) return { title: 'Vérifie la source', sub: 'Relis ce qui se dit et regarde les images clés, puis continue.' };
  if (s.depart === 'lien') return { title: 'Colle le lien TikTok', sub: 'ClipClap récupère la vidéo, six images clés et ce qui se dit.' };
  if (s.depart === 'video') return { title: 'Dépose ta vidéo', sub: 'ClipClap en tire six images clés et ce qui se dit.' };
  return { title: 'Colle les dialogues', sub: 'Une réplique par ligne suffit, dans l’ordre de la vidéo.' };
}

export interface Choix {
  ecran: Ecran;
  nom: string;
  valeur: string;
  detail?: string;
  image?: string;
}
/** Ce que le créateur a décidé, dans l’ordre des écrans. Un choix laissé libre dit ce que l’app fera. */
export function choixDe(d: Draft, writer: string): Choix[] {
  const style = characterStyle(d.styleId);
  const mots = nombreDeMots(d.transcript);
  const roles = d.regie?.roles.length ?? 0;
  const formats = directions.filter((o) => d.options.includes(o.id));
  const duree = formats.find((o) => o.id === 'courte' || o.id === 'longue');
  const tons = formats.filter((o) => o !== duree);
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
      detail: [
        !style && !d.ctype.trim() && 'Choix par défaut',
        roles && `${roles} rôle${roles > 1 ? 's' : ''} à part : ${d.regie?.roles.map((r) => r.nom).join(', ')}`,
      ]
        .filter(Boolean)
        .join(' · '),
      image: style?.image,
    },
    {
      ecran: 'style',
      nom: 'Style',
      valeur: d.regie?.ambiance ?? 'Ambiance automatique',
      detail: d.regie?.camera ? `Caméra · ${d.regie.camera}` : `${writer} choisit la caméra`,
      image: ambiances.find((a) => a.nom === d.regie?.ambiance)?.image,
    },
    {
      ecran: 'duree',
      nom: 'Durée',
      valeur: d.cible ? `${d.cible} s` : (duree?.label ?? 'Automatique · 70 à 80 s'),
    },
    {
      ecran: 'duree',
      nom: 'Ton',
      valeur: tons.length ? tons.map((o) => o.label).join(' · ') : d.idea != null ? 'Selon ton idée' : 'Fidèle à la source',
    },
  ];
}
