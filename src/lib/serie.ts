import { champsSerie as champs, type Package, parsePackage, repliques } from './parse';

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

// « Fils ouverts » est presque toujours rempli : lue seulement à sa place, la question du cliffhanger n'arrivait jamais à l'épisode suivant.
function questionLaissee(p: Package) {
  const ligne = p.meta.find((t) => /^Cliffhanger\s*:/i.test(t)) ?? '';
  const texte = ligne.slice(ligne.indexOf(':') + 1).trim();
  return /^(non|aucun)(?![\p{L}])/iu.test(texte) ? '' : texte.replace(/^oui(?![\p{L}])[\s,.:;+—–-]*/iu, '');
}

export function episodeSuivant(p: Package): Bible {
  const precedent = p.serie ?? {};
  const numero = precedent.episode ?? Number(p.meta.join('\n').match(/^Parties?\s*:\s*(?:Partie\s+)?([1-9]\d{0,7})\b/im)?.[1] ?? 1);
  const objets = new Map<string, string>();
  for (const s of p.scenes) for (const r of s.raccords ?? []) objets.set(r.nom.toLowerCase(), r.fin);
  const plan = p.scenes.at(-1);
  const derniere = p.scenes.flatMap((s) => repliques(s.vid)).at(-1);
  const question = questionLaissee(p);
  const etapes = p.scenes.map((s) => s.change || s.title).join(' → ');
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
    faits: precedent.faits || etapes,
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

/** Écrit le nom de la série sous le titre d'un scénario, avec le numéro d'un premier épisode qui ne le portait pas. */
export function nommerSerie(html: string, nom: string, episode: number) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titre = doc.querySelector('h1') ?? doc.querySelector('h2');
  if (!titre) return html;
  const ecrire = (label: string, valeur: string, remplacer: boolean) => {
    let ligne = titre.nextElementSibling;
    while (ligne?.tagName === 'P' && ligne.textContent.split(':', 1)[0].trim() !== label) ligne = ligne.nextElementSibling;
    if (ligne?.tagName === 'P') {
      if (remplacer) ligne.textContent = `${label} : ${valeur}`;
      return;
    }
    const champ = doc.createElement('p');
    champ.textContent = `${label} : ${valeur}`;
    titre.after(champ);
  };
  ecrire(champs.episode, String(episode), false);
  ecrire(champs.nom, nom, true);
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
