// Ce que la page de l’atelier affiche, calculé sans navigateur ni disque.
import { catalogue } from '../plaquette/catalogue.mjs';

/** Largeur et hauteur d’un JPEG, lues dans son en-tête. */
export function tailleJpeg(octets) {
  for (let i = 2; i < octets.length; ) {
    const marque = octets[i + 1];
    // Un SOF porte la taille. C4, C8 et CC partagent sa plage sans en être.
    if (marque >= 0xc0 && marque <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marque))
      return { w: octets.readUInt16BE(i + 7), h: octets.readUInt16BE(i + 5) };
    i += 2 + octets.readUInt16BE(i + 2);
  }
  throw new Error('Capture illisible : aucune taille dans ce JPEG.');
}

/** Documents rendus par la base de l’artifact, un par ligne, quel que soit le texte ajouté devant. */
export function lireDocuments(texte) {
  const docs = new Map();
  for (const ligne of texte.split('\n')) {
    const debut = ligne.indexOf('{');
    if (debut < 0) continue;
    let doc;
    try {
      doc = JSON.parse(ligne.slice(debut));
    } catch {
      continue;
    }
    if (doc.id && doc.data) docs.set(doc.id, doc.data);
  }
  if (texte.trim() && !docs.size) throw new Error('Aucun document lu. Attendu : un document par ligne, avec `id` et `data`.');
  return docs;
}

/** Les données du tour précédent, depuis sa page publiée (index.html) ou son donnees.json. */
export function lirePrecedent(texte) {
  const page = texte.match(/id="donnees">([\s\S]*?)<\/script>/);
  return JSON.parse(page ? page[1] : texte);
}

/** Typographie française des questions, et un cadre un peu plus large que l’élément sans sortir de la capture. */
function cadrer(id, { w, h }, [x, y, l, t, question, pastille]) {
  const X = Math.max(0, x - 4);
  const Y = Math.max(0, y - 4);
  const zone = { x: X, y: Y, l: Math.min(w, x + l + 4) - X, h: Math.min(h, y + t + 4) - Y };
  if (!(zone.l >= 20 && zone.h >= 12)) throw new Error(`Repère de ${id} hors de la capture ou trop petit : ${[x, y, l, t].join(', ')}`);
  const q = question.replace(/ ([?:»!;])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
  return { ...zone, q, ...(pastille ? { pastille } : {}) };
}

/**
 * @param {{ tour: number, releve: any, tailles: Map<string, { w: number, h: number }>, groupes: any[], identite: any,
 *   reperes?: any, avant?: any, faits?: any, ordre?: string[], precedent?: any, remarques?: Map<string, any>, zones?: Map<string, any>, tous?: boolean }} entree
 */
export function assembler({
  tour,
  releve,
  tailles,
  groupes,
  identite,
  reperes = {},
  avant = {},
  faits = {},
  ordre = [],
  precedent,
  remarques = new Map(),
  zones = new Map(),
  tous = false,
}) {
  const { vues: captures, fenetre } = releve;
  for (const id of [...Object.keys(reperes), ...Object.keys(faits), ...Object.keys(avant), ...ordre])
    if (!captures[id]) throw new Error(`Écran ${id} cité dans reperes.mjs mais absent du relevé.`);
  const montres = Object.entries(captures).filter(([id]) => tous || reperes[id]?.length || faits[id]);
  if (!montres.length) throw new Error('Aucun écran à montrer. Remplis reperes.mjs, ou ajoute --tous.');
  const anciennes = new Map((precedent?.vues ?? []).map((v) => [v.id, v]));
  const vues = catalogue(
    montres.map(([id, { titre, source }]) => {
      const { w, h } = tailles.get(id);
      const reprises = avant[id] ?? (anciennes.has(id) ? [id] : []);
      for (const a of reprises) if (!anciennes.has(a)) throw new Error(`Écran ${a} repris par ${id} mais absent du tour précédent.`);
      return { id, titre, source, w, h, longue: h > fenetre.height, avant: reprises };
    }),
    groupes.map((g) => g.codes).join(''),
  );
  // L’ordre d’un parcours, quand il ne suit pas celui des numéros.
  const rang = ({ id }) => ordre.indexOf(id);
  vues.sort((a, b) => (a.id[0] === b.id[0] && rang(a) >= 0 && rang(b) >= 0 ? rang(a) - rang(b) : 0));

  // Le premier atelier enregistrait ses remarques sans préfixe.
  const du = (docs, id) => docs.get(`v${tour - 1}-${id}`) ?? docs.get(id);
  const repris = new Set(vues.flatMap((v) => v.avant));
  const anciens = {};
  for (const id of repris) {
    const { titre, w, h } = anciennes.get(id);
    const cadres = (du(zones, id)?.zones ?? []).map(({ ligne, x, y, l, h: haut }) => ({ ligne, x, y, l, h: haut }));
    anciens[id] = { titre, w, h, texte: du(remarques, id)?.texte ?? '', zones: cadres };
  }
  const oubliees = [...anciennes.keys()].filter((id) => !repris.has(id) && du(remarques, id)?.texte?.trim());
  return {
    donnees: {
      tour,
      ...identite,
      groupes: groupes.filter((g) => vues.some((v) => v.id[0] === g.codes)),
      vues,
      guides: Object.fromEntries(vues.map((v) => [v.id, (reperes[v.id] ?? []).map((r) => cadrer(v.id, v, r))])),
      faits,
      anciens,
    },
    /** Remarques du tour précédent qu’aucun écran ne reprend : à traiter ou à dire à l’utilisateur. */
    oubliees,
    sansRepere: vues.filter((v) => !reperes[v.id]?.length).map((v) => v.id),
  };
}

/** La page complète. Un texte des remarques ne peut pas fermer la balise qui porte les données. */
export const remplir = (modele, donnees) =>
  modele.replace('"__DONNEES__"', () => JSON.stringify(donnees, null, 1).replaceAll('<', '\\u003c'));

/** Position des éléments d’un écran, pour poser un repère sans mesurer à l’œil. */
export function positions(releve, motif, boutons = false) {
  const lignes = [];
  for (const [id, { titre, cible, elements }] of Object.entries(releve.vues)) {
    if (!motif.test(id)) continue;
    lignes.push(`# ${id} ${titre}${cible ? ` · partie ${cible}` : ''}`);
    const vus = new Set();
    for (const { balise, role, boite, texte } of elements) {
      const cle = boite.join();
      if (vus.has(cle) || (balise === 'button' && boite[3] < 45 && !boutons)) continue;
      vus.add(cle);
      lignes.push(`${balise}${role ? `.${role}` : ''} ${cle} ${texte}`);
    }
  }
  return lignes.join('\n');
}
