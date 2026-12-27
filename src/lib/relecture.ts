import { corrigerPrompt } from './correction';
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
  /** Le créateur garde l’élément tel quel : ne plus rien proposer tant que `source` ne change pas. */
  gardee?: true;
}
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
  for (const groupe of [aRelire.filter((c) => c.startsWith('char:')), aRelire.filter((c) => !c.startsWith('char:'))])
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

export function demandeRelecture(consigne: string, relire: Piece[], references: { cle: string; titre: string }[]) {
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
        (a.alertes === undefined || alertesValides(a.alertes)) &&
        (a.correction === undefined || !!corrigerPrompt('', a.correction)),
    )
  );
}

export function lireAvis(reponse: string, cles: string[]): Record<string, Avis> {
  const illisible = new Error('Relecture illisible. Relance-la.');
  let avis: unknown;
  try {
    avis = JSON.parse(reponse.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')).avis;
  } catch {
    throw illisible;
  }
  if (!Array.isArray(avis) || avis.length !== cles.length) throw illisible;
  return Object.fromEntries(
    cles.map((cle) => {
      const a = avis.find((x) => x?.cle === cle);
      if (!a || !['garder', 'refaire'].includes(a.verdict) || typeof a.raison !== 'string' || !a.raison.trim()) throw illisible;
      const correction = typeof a.correction === 'string' ? a.correction.trim().replace(/\s+/g, ' ') : '';
      // Une correction trop longue ou qui imite une réplique ne s’ajoute pas : l’avis reste utile sans elle.
      const applicable = a.verdict === 'refaire' && corrigerPrompt('', correction);
      return [cle, { verdict: a.verdict, raison: a.raison.trim().slice(0, 300), ...(applicable && { correction }) }];
    }),
  );
}

/** Une image de scène qui n’est pas en 9:16 laisse des bandes noires ou coupe un personnage dans la vidéo. Se mesure sans IA. */
export const formatVertical = (largeur: number, hauteur: number) => Math.abs(largeur / hauteur / (9 / 16) - 1) < 0.04;
export const HORS_FORMAT: Avis = {
  verdict: 'refaire',
  raison: 'L’image n’est pas au format vertical 9:16. La vidéo aurait des bandes noires ou couperait un personnage.',
  correction: 'Image verticale 9:16 en plein cadre, sans bande ni bordure. Garde les personnages, leurs poses, les objets et le décor.',
};
