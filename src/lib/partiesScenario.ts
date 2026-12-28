import { scenesAnnoncees } from './packageProgress';
import { norm } from './parse';

/** Un passage : du texte, ou une consigne pour l’image, la vidéo ou une planche (bloc de code). */
export interface Passage {
  consigne: boolean;
  texte: string;
}
export interface Section {
  titre: string;
  passages: Passage[];
}
export interface Partie {
  id: string;
  nom: string;
  /** Numéro de scène, pour un onglet court. */
  scene?: number;
  /** `partielle` : l’IA est passée à la suite sans en écrire les deux consignes. */
  etat: 'ecrite' | 'encours' | 'partielle' | 'attendue';
  titre: string;
  sections: Section[];
}

const noms: Record<string, string> = {
  histoire: 'Histoire',
  personnages: 'Personnages',
  verification: 'Vérification',
  miniature: 'Miniature',
};
/** Un numéro aberrant écrit par l’IA ne doit pas créer des milliers d’onglets. */
const SCENES_MAX = 60;
function partieDe(titre: string) {
  const t = norm(titre);
  const scene = t.match(/^SCENE (\d+)\b/);
  if (scene && Number(scene[1]) > 0 && Number(scene[1]) <= SCENES_MAX) return `scene-${Number(scene[1])}`;
  if (t.startsWith('HISTOIRE')) return 'histoire';
  if (t.startsWith('PERSONNAGES DE REFERENCE')) return 'personnages';
  if (t.startsWith('TEST DU PETIT COUSIN')) return 'verification';
  if (t.startsWith('MINIATURE')) return 'miniature';
}
/** « SCÈNE 4 — 🔑 Le casier — 10 secondes » → « Le casier — 10 secondes ». L’onglet dit déjà le reste. */
const titreCourt = (titre: string) =>
  titre
    .replace(/\*\*/g, '')
    .replace(/^[^\p{L}\d]+/u, '')
    .replace(/^(?:SC[ÈE]NE\s+\d+|HISTOIRE)\s*[—–:-]\s*/i, '')
    .replace(/^[^\p{L}\d«"]+/u, '')
    .trim();
function titreSection(titre: string) {
  const t = norm(titre);
  if (t.startsWith('PROMPT IMAGE')) return 'Consignes pour l’image';
  if (/^(VERSION|PROMPT VIDEO)\b/.test(t)) return 'Consignes pour la vidéo';
  return titreCourt(titre);
}
/** Les repères que le Studio remplace, et celui qui arrive lettre par lettre. */
const sansReperes = (texte: string) =>
  texte
    .replace(/[ \t]*\[\[(?:IMAGE|FICHE)\]\]/g, '')
    .replace(/[ \t]*\[\[[A-Z]*\]?$/, '')
    .trim();

/**
 * Le scénario en cours d’écriture, rangé par partie pour l’écran. Lecture provisoire : l’import reste fondé sur parsePackage.
 * Chaque réponse se lit à part, car une réponse coupée peut laisser un bloc de code ouvert. Une scène réécrite remplace
 * l’ancienne, comme à l’import ; une fiche ou une consigne reprise aussi.
 */
export function partiesScenario(textes: string[], total = 0): Partie[] {
  const recues = new Map<string, Partie>();
  const ouvrir = (id: string) => {
    let partie = recues.get(id);
    if (!partie) {
      const scene = Number(id.match(/^scene-(\d+)$/)?.[1]) || undefined;
      partie = { id, nom: scene ? `Scène ${scene}` : noms[id], ...(scene && { scene }), etat: 'attendue', titre: '', sections: [] };
      recues.set(id, partie);
    }
    return partie;
  };
  // Réponse d’où vient chaque section : seule une réponse suivante la remplace.
  const origine = new Map<Section, number>();
  let courante: Partie | undefined;
  let section: Section | undefined;
  const ecrire = (ligne: string, consigne: boolean) => {
    courante ??= ouvrir('histoire');
    if (!section) {
      section = { titre: '', passages: [] };
      courante.sections.push(section);
    }
    const dernier = section.passages.at(-1);
    if (dernier?.consigne === consigne) dernier.texte += `\n${ligne}`;
    else section.passages.push({ consigne, texte: ligne });
  };
  textes.forEach((texte, n) => {
    const lignes = texte.split(/\r?\n/);
    // Un titre ou une clôture à moitié reçus s’afficheraient une seconde comme du texte.
    if (n === textes.length - 1 && /^\s*[#`~[]/.test(lignes.at(-1) ?? '')) lignes.pop();
    let consigne = false;
    for (const ligne of lignes) {
      if (/^\s*(?:```|~~~)/.test(ligne)) {
        consigne = !consigne;
        // Deux consignes qui se suivent restent deux blocs.
        if (consigne) section?.passages.push({ consigne, texte: '' });
        continue;
      }
      const titre = consigne ? undefined : ligne.match(/^\s*#{1,4}\s+(.*)$/)?.[1];
      if (titre === undefined) {
        if (!/^\s*\[(?:SUITE|FIN DU PACKAGE)\]\s*$/i.test(ligne)) ecrire(ligne, consigne);
        continue;
      }
      const id = partieDe(titre);
      if (id) {
        if (id.startsWith('scene-')) recues.delete(id);
        courante = ouvrir(id);
        section = undefined;
        if (id === 'histoire' || courante.scene) courante.titre = titreCourt(titre);
        continue;
      }
      courante ??= ouvrir('histoire');
      const nom = titreSection(titre);
      const suivante: Section = { titre: nom, passages: [] };
      origine.set(suivante, n);
      const reprise = courante.sections.findIndex((s) => norm(s.titre) === norm(nom) && (origine.get(s) ?? n) < n);
      if (reprise < 0) courante.sections.push(suivante);
      else courante.sections[reprise] = suivante;
      section = suivante;
    }
  });
  for (const partie of recues.values()) {
    for (const s of partie.sections) s.passages = s.passages.map((p) => ({ ...p, texte: sansReperes(p.texte) })).filter((p) => p.texte);
    partie.sections = partie.sections.filter((s) => s.titre || s.passages.length);
    const consignes = partie.sections.flatMap((s) => s.passages).filter((p) => p.consigne).length;
    partie.etat = partie === courante ? 'encours' : partie.scene && consignes < 2 ? 'partielle' : 'ecrite';
  }
  const numeros = [...recues.values()].flatMap((p) => p.scene ?? []);
  const scenes = Math.min(SCENES_MAX, Math.max(total || scenesAnnoncees(textes[0] ?? ''), ...numeros));
  const ids = [
    'histoire',
    'personnages',
    ...Array.from({ length: scenes }, (_, i) => `scene-${i + 1}`),
    ...(recues.has('verification') ? ['verification'] : []),
    'miniature',
  ];
  return ids.map(ouvrir);
}
