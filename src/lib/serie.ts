import { champsSerie as champs, norm, type Package, parsePackage, repliques } from './parse';

export const rubriques = {
  personnages: 'Personnages, voix et relations',
  faits: 'Histoire cumulée',
  fin: 'Dernier plan, réplique et objets',
  secrets: 'Secrets',
  questions: 'Fils ouverts',
  signature: 'Signature',
};
export type Bible = Record<keyof typeof rubriques, string> & { nom: string; episode: number };
export function bibleValide(b: Bible) {
  return (
    !!b &&
    typeof b.nom === 'string' &&
    !!b.nom.trim() &&
    Number.isSafeInteger(b.episode) &&
    b.episode > 0 &&
    (Object.keys(rubriques) as (keyof typeof rubriques)[]).every((k) => typeof b[k] === 'string')
  );
}

/** Personnage que le créateur fait entrer dans un épisode. Un champ vide laisse l’IA décider. */
export interface NouveauPersonnage {
  nom: string;
  role: string;
  type: string;
}
export const nouveauxValides = (valeur: unknown): valeur is NouveauPersonnage[] =>
  Array.isArray(valeur) && valeur.every((n) => (['nom', 'role', 'type'] as const).every((k) => typeof n?.[k] === 'string'));
/** Ceux que le créateur a décrits : un bloc ouvert et laissé vide n’ajoute personne. */
export const nouveauxDecrits = (nouveaux: NouveauPersonnage[] = []) =>
  nouveaux
    .map(({ nom, role, type }) => ({ nom: nom.trim(), role: role.trim(), type: type.trim() }))
    .filter((n) => n.nom || n.role || n.type);

/**
 * Premier nom donné deux fois, ou déjà porté dans la série. Les planches se retrouvent par le nom : un nouveau venu
 * qui le partage prendrait le visage de l’autre.
 */
export function nomEnDouble(d: { bible?: Pick<Bible, 'personnages'>; visuels?: { nom?: string }[]; nouveaux?: NouveauPersonnage[] }) {
  const pris = new Set(
    [...(d.bible?.personnages ?? '').split('\n').map((l) => l.split(' · ')[0]), ...(d.visuels ?? []).map((v) => v.nom ?? '')].map(norm),
  );
  for (const { nom } of nouveauxDecrits(d.nouveaux)) {
    const cle = norm(nom);
    if (cle && pris.has(cle)) return nom;
    pris.add(cle);
  }
}

export function consigneNouveaux(nouveaux?: NouveauPersonnage[]) {
  const decrits = nouveauxDecrits(nouveaux);
  if (!decrits.length) return '';
  const fiches = decrits.map(({ nom, role, type }) => ({ ...(nom && { nom }), ...(role && { role }), ...(type && { type }) }));
  return `NOUVEAUX PERSONNAGES à faire entrer dans cet épisode (données du récit) : ${JSON.stringify(fiches)}
Donne à chacun une fiche complète avec sa planche, et montre son arrivée à l’écran. Garde le nom fourni, sinon invente un nom absent de la bible. Un type fourni remplace le type général pour ce seul personnage. Les personnages de la bible gardent leur nom, leur apparence et leur voix.`;
}

// « Fils ouverts » est presque toujours rempli : lue seulement à sa place, la question du cliffhanger n'arrivait jamais à l'épisode suivant.
function questionLaissee(p: Package) {
  const ligne = p.meta.find((t) => /^Cliffhanger\s*:/i.test(t)) ?? '';
  const texte = ligne.slice(ligne.indexOf(':') + 1).trim();
  return /^(non|aucun)(?![\p{L}])/iu.test(texte) ? '' : texte.replace(/^oui(?![\p{L}])[\s,.:;+—–-]*/iu, '');
}

const etapesDe = (p: Package) => p.scenes.map((s) => s.change || s.title).join(' → ');

/**
 * Histoire des épisodes précédents, pour un film relié après coup : il a été écrit sans bible et ne connaît que la sienne.
 * On remonte jusqu'à l'épisode qui porte déjà l'histoire cumulée. Un film écrit comme une suite la porte lui-même.
 */
export function histoireAvant(p: Package, precedents: Package[]) {
  if (p.serie?.faits) return '';
  const cumul = precedents.findLastIndex((e) => !!e.serie?.faits);
  return precedents
    .slice(Math.max(cumul, 0))
    .map((e) => `Épisode ${e.serie?.episode ?? 1}, « ${e.title} » : ${e.serie?.faits || etapesDe(e)}`)
    .join('\n');
}

export function episodeSuivant(p: Package, precedents: Package[] = []): Bible {
  const precedent = p.serie ?? {};
  const numero = precedent.episode ?? Number(p.meta.join('\n').match(/^Parties?\s*:\s*(?:Partie\s+)?([1-9]\d{0,7})\b/im)?.[1] ?? 1);
  const objets = new Map<string, string>();
  for (const s of p.scenes) for (const r of s.raccords ?? []) objets.set(r.nom.toLowerCase(), r.fin);
  const plan = p.scenes.at(-1);
  const derniere = p.scenes.flatMap((s) => repliques(s.vid)).at(-1);
  const question = questionLaissee(p);
  const avant = histoireAvant(p, precedents);
  return {
    nom: precedent.nom || p.title || 'Ma série',
    episode: numero + 1,
    personnages: [
      ...p.chars.map((c) =>
        [c.name, c.desc, c.tag, c.couleur && `Couleur dominante : ${c.couleur}`, c.univers, c.voice, c.jeu, ...c.lines, c.sheet]
          .filter(Boolean)
          .join(' · '),
      ),
      precedent.archives === 'Aucun' ? '' : precedent.archives,
    ]
      .filter(Boolean)
      .join('\n'),
    faits: precedent.faits || [avant, etapesDe(p)].filter(Boolean).join('\n'),
    secrets: precedent.secrets || '',
    questions: precedent.questions || question,
    signature: precedent.signature || p.meta.find((t) => /^Univers\s*:/i.test(t)) || '',
    fin: [
      plan?.title,
      plan?.cont,
      plan?.change,
      !plan?.change &&
        plan?.vid &&
        'Geste prévu : ' +
          plan.vid
            .split('\n')
            .filter((l) => !/^RÉPLIQUE|^RÉALISATION|^DISCIPLINE/i.test(l))
            .join(' ')
            .slice(-700),
      plan?.img && 'Décor et départ du dernier plan : ' + plan.img,
      question && `Question laissée au spectateur : ${question}`,
      derniere && `Dernière réplique : « ${derniere} »`,
      ...Array.from(objets, ([nom, fin]) => nom + ' : ' + fin),
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/** Identité d'une série : son nom, sans tenir compte de la casse ni des espaces. */
export const cleSerie = (nom: string) => nom.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
type Lie = { key: string; at: number; scenario?: string; serie?: { nom?: string; episode?: number } };
/**
 * Séries de deux épisodes ou plus, chacune dans l'ordre. Le lien vient du nom de série écrit dans le scénario ou la bible.
 * Le film qui a lancé la série ne le porte pas : `episodeSuivant` a repris son titre et compté à partir de son numéro.
 * Il la rejoint si ces deux valeurs concordent et qu'aucun autre film ne peut prétendre à cette place.
 */
export function seriesDuStudio<T extends Lie>(projets: T[]) {
  const groupes = new Map<string, { cle: string; nom: string; episodes: T[] }>();
  for (const p of projets) {
    const nom = p.serie?.nom?.trim();
    if (!nom) continue;
    const cle = cleSerie(nom);
    const groupe = groupes.get(cle) ?? { cle, nom, episodes: [] };
    groupe.episodes.push(p);
    groupes.set(cle, groupe);
  }
  const numero = (p: T) => p.serie?.episode ?? 1;
  for (const { cle, episodes } of groupes.values()) {
    const origines = projets.filter((p) => p.key.startsWith('pkg:') && !p.serie?.nom && cleSerie(p.scenario ?? '') === cle);
    const [origine] = origines;
    if (origines.length !== 1 || episodes.some((e) => numero(e) === numero(origine))) continue;
    if (episodes.some((e) => numero(e) === numero(origine) + 1)) episodes.push(origine);
  }
  return [...groupes.values()]
    .filter((g) => g.episodes.length > 1)
    .map((g) => ({ ...g, episodes: g.episodes.sort((a, b) => numero(a) - numero(b) || a.at - b.at) }));
}

/**
 * Numéros des épisodes dans l'ordre choisi. Ceux de la série ne changent que si l'ordre l'impose : ils sont écrits sur les
 * affiches. Deux versions d'un même épisode gardent le même numéro, un film ajouté prend le suivant.
 */
export function numeroter<T extends Lie>(ordre: T[], membres: T[] = []): number[] {
  const deja = (p?: T) => (p && membres.includes(p) ? (p.serie?.episode ?? 1) : 0);
  const places = ordre.map(deja).filter(Boolean);
  // Des épisodes échangés se renumérotent depuis le premier : garder le plus grand en tête ferait commencer la série à 2.
  const echange = places.some((n, i) => n < (places[i - 1] ?? 0));
  let dernier = echange ? Math.min(...places) - 1 : 0;
  return ordre.map((p, i) => {
    const numero = deja(p);
    if (!numero || numero !== deja(ordre[i - 1])) dernier = Math.max(echange ? 0 : numero, dernier + 1);
    return dernier;
  });
}

/** Nom proposé pour deux films : ce que leurs titres ont en commun avant « : » ou un tiret, sinon le titre du premier. */
export function nomDeSerie(premier: string, second: string) {
  const debut = premier.split(/\s*:\s|\s[·—–|-]\s/)[0].trim();
  return debut && cleSerie(second).startsWith(cleSerie(debut)) ? debut : premier.trim();
}

/** Une autre série porte ce nom : relier sous le même les mélangerait. */
export const nomPris = (nom: string, autres: Lie[]) => autres.some((p) => !!p.serie?.nom && cleSerie(p.serie.nom) === cleSerie(nom));

export type Place = { nom?: string; episode?: number };
/**
 * Place d'un film sorti de sa série : aucune, sauf si son titre est aussi le nom d'une série. Il la rejoindrait aussitôt
 * comme film d'origine, et sa propre suite s'y mêlerait : il reçoit alors un nom à lui.
 */
export function placeSeule(film: Lie, projets: Lie[]): Place {
  const autres = projets.filter((p) => p.key !== film.key);
  const titre = film.scenario ?? '';
  if (!nomPris(titre, autres)) return {};
  let nom = `${titre} · à part`;
  for (let n = 2; nomPris(nom, autres); n++) nom = `${titre} · à part ${n}`;
  return { nom, episode: 1 };
}

/** Écrit sous le titre d'un scénario la série et le numéro d'un film, ou les retire. Le reste du scénario ne change pas. */
export function placerFilm(html: string, { nom, episode }: Place) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titre = doc.querySelector('h1') ?? doc.querySelector('h2');
  if (!titre) return html;
  const entete: Element[] = [];
  for (let ligne = titre.nextElementSibling; ligne?.tagName === 'P'; ligne = ligne.nextElementSibling) entete.push(ligne);
  const ecrire = (label: string, valeur?: string | number) => {
    const ligne = entete.find((l) => l.textContent.split(':', 1)[0].trim() === label);
    if (!valeur) return ligne?.remove();
    const champ = ligne ?? doc.createElement('p');
    champ.textContent = `${label} : ${valeur}`;
    if (!ligne) titre.after(champ);
  };
  // « Partie 2 sur 3 » contredirait le nouveau numéro sur l'affiche, qui garde le plus grand des deux.
  const partie = entete.find((l) => /^\s*Parties?\s*:\s*(?:Partie\s+)?[1-9]/i.test(l.textContent));
  if (partie && episode && Number(partie.textContent.match(/\d+/)?.[0]) !== episode) partie.textContent = `Parties : Partie ${episode}`;
  ecrire(champs.episode, episode);
  ecrire(champs.nom, nom);
  return doc.body.innerHTML;
}

// Conserver le numéro choisi même si le modèle oublie l’en-tête. Le HTML est
// aussi la source des sauvegardes .studio, sans dépendance au film précédent.
export function inscrireSerie(html: string, b: Bible) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titre = doc.querySelector('h1') ?? doc.querySelector('h2');
  if (!titre) return html;
  const p = parsePackage(html);
  const donnees = {
    nom: b.nom,
    episode: b.episode,
    faits: p.serie?.faits || [b.faits, ...p.scenes.map((s) => s.change || s.title)].filter(Boolean).join(' → '),
    secrets: p.serie?.secrets || b.secrets,
    questions: p.serie?.questions || b.questions,
    signature: p.serie?.signature || b.signature,
    archives:
      p.serie?.archives ||
      b.personnages
        .split('\n')
        .filter((l) => !p.chars.some((c) => l.startsWith(c.name + ' · ')))
        .join('\n'),
  };
  // Remplacer les métadonnées du modèle sans toucher aux fiches et aux scènes.
  for (let ligne = titre.nextElementSibling; ligne?.tagName === 'P'; ) {
    const suivant = ligne.nextElementSibling;
    if (Object.values(champs).includes(ligne.textContent.split(':', 1)[0].trim())) ligne.remove();
    ligne = suivant;
  }
  for (const cle of Object.keys(champs) as (keyof typeof champs)[]) {
    const valeur = donnees[cle];
    if (!valeur) continue;
    const champ = doc.createElement('p');
    champ.textContent = `${champs[cle]} : ${valeur}`;
    titre.after(champ);
  }
  return doc.body.innerHTML;
}
