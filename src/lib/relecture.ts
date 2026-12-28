import { corrigerPrompt } from './correction';
import type { Recognition } from './speech';
import { type Alerte, texteAlerte } from './visual';

/** Avis de l’IA sur une image reçue. Il conseille, le créateur décide. */
export interface Avis {
  /** Fichier relu. Une autre prise n’a pas encore d’avis. */
  source?: string;
  verdict: 'garder' | 'refaire';
  raison: string;
  /** À ajouter à la consigne avant un nouvel essai. */
  correction?: string;
  /** Vidéo seulement : moments signalés par le contrôle visuel. Une liste vide veut dire « vérifiée ». */
  alertes?: Alerte[];
  /** Dialogue seulement : ce que l’ordinateur a entendu, pour ne pas réécouter la vidéo à chaque ouverture. */
  ecoute?: Recognition;
  /** Départage des miniatures seulement : la proposition que l’IA conseille. */
  preferee?: string;
  /** Le créateur garde l’élément tel quel : ne plus rien proposer tant que `source` ne change pas. */
  gardee?: true;
}
/** Ce qui se relit ensemble. `film` : images et miniatures d’un coup, au montage. */
export type Groupe = 'planches' | 'images' | 'miniatures' | 'film';
export function duGroupe(groupe: Groupe, cle: string) {
  const sien = cle.startsWith('char:') ? 'planches' : cle.startsWith('scene:') ? 'images' : 'miniatures';
  return sien === groupe || (groupe === 'film' && sien !== 'planches');
}
/** Le conseil porte sur un lot d’affiches précis : en refaire une l’efface. */
export const DEPARTAGE = 'departage';
export const sourceDepartage = (urls: string[]) => urls.join(' ');
/** Étiquette d’un avis, sur l’image ou au-dessus de son explication. */
export const ETIQUETTES = {
  garder: { status: 'ready', label: 'À garder' },
  refaire: { status: 'to_recover', label: 'À refaire' },
} as const;
type Garde = Record<string, Avis> | undefined;
/** `source` : ce qui a été jugé, l’adresse d’un fichier ou le texte d’une réplique. */
export const estGardee = (avis: Garde, cle: string, source?: string) => !!source && !!avis?.[cle]?.gardee && avis[cle].source === source;
export const avisGarde = (source: string, avant?: Avis): Avis & { source: string } => ({
  verdict: 'garder',
  raison: 'Tu as choisi de la garder.',
  source,
  gardee: true,
  ...(avant?.source === source && avant.alertes && { alertes: avant.alertes }),
});
/** Le contrôle visuel d’une vidéo, sous la forme gardée avec le film. */
export function avisVideo(source: string, alertes: Alerte[]): Avis & { source: string } {
  const nettes = alertes.filter((a) => a.avis !== 'ecartee');
  return {
    verdict: nettes.length ? 'refaire' : 'garder',
    raison: nettes.length ? nettes.map(texteAlerte).join(' ').slice(0, 300) : 'Aucun écart repéré sur les 16 vues.',
    source,
    alertes,
  };
}
/** Un dialogue déjà écouté. Le niveau sonore sert au calage : quatre décimales suffisent. */
export const avisEcoute = (source: string, { text, chunks, levels }: Recognition): Avis & { source: string } => ({
  verdict: 'garder',
  raison: 'Dialogue écouté sur l’ordinateur.',
  source,
  ecoute: { text, ...(chunks && { chunks }), ...(levels && { levels: levels.map((v) => Math.round(v * 1e4) / 1e4) }) },
});
/** « Arrêter » tient pour ce film, même après un redémarrage. La source ne change jamais : ce choix ne dépend d’aucun fichier. */
export const avisArret = {
  cle: 'verification',
  source: 'film',
  note: (arretee: boolean): Avis & { source: string } => ({
    verdict: 'garder',
    raison: arretee ? 'Vérification arrêtée.' : 'Vérification reprise.',
    source: 'film',
    ...(arretee && { gardee: true }),
  }),
};
/** Refaire part toujours avec une consigne : sans correction écrite par l’IA, le défaut est présenté comme à éviter. */
export function correctionImage({ correction, raison }: Avis) {
  return [correction, `Éviter ce défaut de l’image précédente : ${raison.replace(/\s+/g, ' ')}`].find((t) => t && corrigerPrompt('', t));
}
export interface Piece {
  cle: string;
  titre: string;
  consigne: string;
  /** Action prévue dans la vidéo, pour juger la pose de départ. */
  action?: string;
  largeur: number;
  hauteur: number;
  /** Prises déjà écartées : sans elles, l’IA demanderait un essai de plus à chaque relecture. */
  essais: number;
}
export interface Lot {
  /** Images à juger. */
  relire: string[];
  /** Planches et image voisine, jointes pour comparer. */
  references: string[];
}
const PAR_LOT = 4;

/** Regroupe les images voisines : une plaque qui change de couleur ne se voit qu’en comparant deux scènes.
    `planches` : planches citées par chaque image. `ordre` : toutes les images du film, relues ou non. */
export function lots(aRelire: string[], ordre: string[], planches: Record<string, string[]>): Lot[] {
  const resultat: Lot[] = [];
  const du = (groupe: Groupe) => aRelire.filter((c) => duGroupe(groupe, c));
  // Plusieurs miniatures partent ensemble et à part : l’IA les compare entre elles. Une seule complète le dernier lot d’images.
  const suite = du('miniatures').length > 1 ? [du('images'), du('miniatures')] : [du('film')];
  for (const groupe of [du('planches'), ...suite])
    for (let i = 0; i < groupe.length; i += PAR_LOT) {
      const relire = groupe.slice(i, i + PAR_LOT);
      const scenes = ordre.filter((c) => c.startsWith('scene:'));
      const voisines = relire.flatMap((c) => {
        const n = scenes.indexOf(c);
        if (n < 0) return [];
        const [avant, apres] = [scenes[n - 1], scenes[n + 1]];
        const seule = !relire.includes(avant) && !relire.includes(apres);
        const premiere = c === relire.find((x) => x.startsWith('scene:'));
        return seule ? [avant ?? apres] : premiere ? [avant] : [];
      });
      const references = new Set([...relire.flatMap((c) => planches[c] ?? []), ...voisines.filter(Boolean)]);
      resultat.push({ relire, references: [...references].filter((c) => !relire.includes(c)) });
    }
  return resultat;
}

/** `departager` : miniatures à comparer, parmi celles à relire. */
export function demandeRelecture(
  consigne: string,
  relire: Piece[],
  references: { cle: string; titre: string }[],
  departager: string[] = [],
) {
  const pieces = [...references.map((r) => `${r.titre} (référence)`), ...relire.map((p) => `${p.titre} (à relire)`)];
  const donnees = {
    pieces_jointes_dans_l_ordre: pieces.map((nom, i) => `${i + 1}. ${nom}`),
    a_relire: relire.map(({ cle, titre, consigne, action, largeur, hauteur, essais }) => ({
      cle,
      titre,
      format: `${largeur} × ${hauteur}`,
      ...(essais && { essais_precedents: essais }),
      ...(action && { action_de_la_video: action }),
      consigne,
    })),
    ...(departager.length > 1 && { a_departager: departager }),
  };
  return `${consigne}\n${JSON.stringify(donnees)}`;
}

const alertesValides = (value: unknown) =>
  Array.isArray(value) &&
  value.length <= 2 &&
  value.every(
    (a) =>
      Number.isFinite(a?.t) &&
      a.t >= 0 &&
      typeof a.detail === 'string' &&
      !!a.detail.trim() &&
      a.detail.length <= 350 &&
      (a.correction === undefined || (typeof a.correction === 'string' && !!corrigerPrompt('', a.correction))) &&
      [undefined, 'confirmee', 'ecartee'].includes(a.avis),
  ) &&
  // Le texte sert de clé à l’affichage : deux alertes égales arrêteraient le rendu.
  new Set(value.map(texteAlerte)).size === value.length;

const ecouteValide = (value: unknown) => {
  const { text, chunks, levels } = (value ?? {}) as Partial<Recognition>;
  const temps = (t: unknown) => t === null || Number.isFinite(t);
  return (
    typeof text === 'string' &&
    text.length <= 10_000 &&
    (levels === undefined || (Array.isArray(levels) && levels.length <= 10_000 && levels.every(Number.isFinite))) &&
    (chunks === undefined ||
      (Array.isArray(chunks) &&
        chunks.length <= 2_000 &&
        chunks.every((c) => typeof c?.text === 'string' && Number.isFinite(c.timestamp?.[0]) && temps(c.timestamp[1]))))
  );
};

export function avisValides(value: unknown): value is Record<string, Avis> {
  const texte = (v: unknown, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max;
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value as Record<string, Avis>).every(
      (a) =>
        ['garder', 'refaire'].includes(a?.verdict) &&
        texte(a.raison, 300) &&
        texte(a.source, 500) &&
        (a.gardee === undefined || a.gardee === true) &&
        (a.preferee === undefined || texte(a.preferee, 20)) &&
        (a.alertes === undefined || alertesValides(a.alertes)) &&
        (a.ecoute === undefined || ecouteValide(a.ecoute)) &&
        (a.correction === undefined || !!corrigerPrompt('', a.correction)),
    )
  );
}

export function lireAvis(reponse: string, cles: string[], departager: string[] = []): Record<string, Avis> {
  const illisible = new Error('Relecture illisible. Relance-la.');
  let avis: unknown;
  let preferee: { cle?: unknown; raison?: unknown } | undefined;
  try {
    ({ avis, preferee } = JSON.parse(reponse.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')));
  } catch {
    throw illisible;
  }
  const conseil: Record<string, Avis> = {};
  if (departager.length > 1) {
    const { cle, raison } = preferee ?? {};
    if (typeof cle !== 'string' || !departager.includes(cle) || typeof raison !== 'string' || !raison.trim()) throw illisible;
    conseil[DEPARTAGE] = { verdict: 'garder', raison: raison.trim().slice(0, 300), preferee: cle };
  }
  if (!Array.isArray(avis) || avis.length !== cles.length) throw illisible;
  const lus = Object.fromEntries(
    cles.map((cle): [string, Avis] => {
      const a = avis.find((x) => x?.cle === cle);
      if (!a || !['garder', 'refaire'].includes(a.verdict) || typeof a.raison !== 'string' || !a.raison.trim()) throw illisible;
      const correction = typeof a.correction === 'string' ? a.correction.trim().replace(/\s+/g, ' ') : '';
      // Une correction trop longue ou qui imite une réplique ne s’ajoute pas : l’avis reste utile sans elle.
      const applicable = a.verdict === 'refaire' && corrigerPrompt('', correction);
      return [cle, { verdict: a.verdict, raison: a.raison.trim().slice(0, 300), ...(applicable && { correction }) }];
    }),
  );
  return { ...lus, ...conseil };
}

/** Une image de scène qui n’est pas en 9:16 laisse des bandes noires ou coupe un personnage dans la vidéo. Se mesure sans IA. */
export const formatVertical = (largeur: number, hauteur: number) => Math.abs(largeur / hauteur / (9 / 16) - 1) < 0.04;
export const HORS_FORMAT: Avis = {
  verdict: 'refaire',
  raison: 'L’image n’est pas au format vertical 9:16. La vidéo aurait des bandes noires ou couperait un personnage.',
  correction: 'Image verticale 9:16 en plein cadre, sans bande ni bordure. Garde les personnages, leurs poses, les objets et le décor.',
};
