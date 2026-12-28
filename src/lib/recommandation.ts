import { type Direction, estTon } from './adaptation';
import { DUREE_MIN } from './durees';

/* Conseils calculés sur place, à partir du texte et de la durée déjà connus : aucun appel IA, aucun quota.
   Un conseil cite ce qui l’a fait naître. Sans indice net, il n’y en a pas : l’écran montre alors les styles populaires. */

export interface Conseil {
  /** `vue` : le personnage décrit, dans une image du style qui en montre plusieurs (`object-view-box`). */
  personnage?: { styleId: string; description: string; vue?: string; pourquoi: string };
  tons: { id: Direction; pourquoi: string }[];
  duree?: { format: 'auto' | 'longue' | number; pourquoi: string };
}

export const nombreDeMots = (texte: string) => texte.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

const liste = (mots: string) => new Set(mots.split(' '));
interface Theme {
  styleId: string;
  sujet: string;
  description: string;
  vue: string;
  /** Ces mots nomment un personnage. */
  etres?: Set<string>;
  /** Ces mots nomment un personnage ou un simple accessoire de l’intrigue. */
  objets?: Set<string>;
  /** Ces mots ne font que confirmer un objet. */
  details?: Set<string>;
}
/* Une famille dont l’histoire fait ses personnages garde son univers : l’adaptation en change les variétés.
   `description` et `vue` désignent un même personnage de l’image du style : regarde-la avant de changer l’une ou l’autre. */
const themes: Theme[] = [
  {
    styleId: 'fruits-humanoides',
    sujet: 'de fruits',
    description: 'Une fraise humanoïde, peau brillante et graines dorées, en robe de soirée rouge, fière et jalouse',
    vue: 'inset(5% 58% 57% 22%)',
    etres: liste(
      'fruit fraise banane pomme poire citron orange peche abricot mangue ananas kiwi cerise raisin framboise pasteque melon prune papaye fresa platano manzana limon fruta strawberry apple lemon peach morango',
    ),
  },
  {
    styleId: 'tasses-cafe',
    sujet: 'de café et de boissons',
    description: 'Une tasse de cappuccino humanoïde, en porcelaine crème, en long manteau camel, pressée et cassante',
    vue: 'inset(5% 60% 57% 20%)',
    objets: liste('cafe tasse expresso cappuccino infusion latte coffee'),
    details: liste('barista serveur serveuse'),
  },
  {
    styleId: 'chocolats',
    sujet: 'de gourmandises',
    description: 'Un carré de chocolat humanoïde, cœur de caramel coulant, en salopette de mécanicien, jovial et débrouillard',
    vue: 'inset(44% 1% 14% 77%)',
    objets: liste('chocolat gateau bonbon dessert caramel praline biscuit chocolate'),
    details: liste('patissier patisserie'),
  },
  {
    styleId: 'smartphones',
    sujet: 'd’écrans et de messages',
    description: 'Un smartphone humanoïde, visage affiché sur l’écran, en costume noir, bavard et indiscret',
    vue: 'inset(2% 77% 60% 3%)',
    objets: liste('telephone smartphone portable tablette phone'),
    details: liste('texto sms ecran appli application message whatsapp instagram selfie batterie chargeur'),
  },
  {
    styleId: 'animaux',
    sujet: 'd’animaux',
    description: 'Un renard humanoïde, pelage roux, en veste orange de livreur, rusé et moqueur',
    vue: 'inset(5% 78% 57% 2%)',
    etres: liste('chien chienne chaton renard lapin ours loup lion singe cheval poule canard animal animaux dog perro gato'),
  },
  {
    styleId: 'robots',
    sujet: 'de machines',
    description: 'Un robot humanoïde, en tôle bleue et rouillée, une vieille radio en guise de torse, bavard et loyal',
    vue: 'inset(12% 2% 46% 75%)',
    etres: liste('robot'),
    objets: liste('machine voiture moteur'),
    details: liste('garage mecanicien reparer reparation boulon outil usine'),
  },
];
const proches = liste('mari femme mere pere soeur frere fille fils belle-mere fiance fiancee famille epoux epouse couple copain copine');
const conflits = liste(
  'trahi trahie trahison mensonge menti mentir menteur menteuse vole volee voleur voleuse vengeance venger divorce trompe trompee vire viree deteste jalouse jaloux jalousie dispute traitre',
);
const rires = liste('blague drole rire rigole rigoler ridicule haha mdr lol marrant farce gag');

const plier = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('œ', 'oe').replaceAll('’', "'");

/** Mots du texte présents dans une liste, au singulier ou au pluriel. */
function trouver(mots: string[], cherches: Set<string> = new Set()) {
  return mots.filter((mot) => {
    const base = plier(mot).replace(/^[a-z]{1,2}'/, '');
    return cherches.has(base) || cherches.has(singulier(base));
  });
}
const singulier = (mot: string) => mot.replace(/^[a-z]{1,2}'/, '').replace(/[sx]$/, '');
/** Leur nombre, avec deux mots différents à citer. */
const reperer = (mots: string[], cherches: Set<string>) => compter(trouver(mots, cherches));
const compter = (trouves: string[]) => ({ total: trouves.length, exemples: [...new Set(trouves.map((m) => m.toLowerCase()))].slice(0, 2) });
const citer = (exemples: string[]) => exemples.map((e) => `« ${e} »`).join(' et ');

const possessifs = liste('mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs');
const lieux = liste('sur sous dans au aux devant derriere de');
const avant = (mots: string[], i: number) => [mots[i - 1] ?? '', mots[i - 2] ?? ''].map(plier);
/** « Son téléphone », « sur l’écran », « la voiture de Léa », « une tasse de café » : une affaire ou un lieu, pas un personnage. */
function accessoire(mots: string[], i: number) {
  const [un, deux] = avant(mots, i);
  const [apres = '', apres2 = ''] = mots.slice(i + 1, i + 3);
  return (
    possessifs.has(un) ||
    possessifs.has(deux) ||
    lieux.has(un) ||
    (lieux.has(deux) && /^(?:l[ea]s?|une?|des)$/.test(un)) ||
    apres === 'du' ||
    /^d['’]\p{Lu}/u.test(apres) ||
    (apres === 'de' && (possessifs.has(plier(apres2)) || /^\p{Lu}/u.test(apres2)))
  );
}
/** « Son chien » appartient à quelqu’un. « Ma fraise » s’adresse à un personnage. */
const compagnon = (mots: string[], i: number) => avant(mots, i).some((m) => /^(?:s(?:on|a|es)|leurs?)$/.test(m));
/* Un être cité deux fois est un personnage. Un objet cité dix fois peut rester un objet : le téléphone qui sonne dans un casier a
   transformé un veilleur de nuit en smartphone (28 décembre 2026). Il faut deux objets différents, ou plusieurs du même et un détail
   de leur famille, présents dans toute l’histoire : au moins un mot sur vingt-cinq. */
function sujet(mots: string[], { etres, objets, details }: Theme) {
  const vivants = trouver(
    mots.filter((_, i) => !compagnon(mots, i)),
    etres,
  );
  const libres = mots.filter((_, i) => !accessoire(mots, i));
  const choses = trouver(libres, objets);
  if (choses.some((m) => /[sx]$/i.test(m))) choses.push(...trouver(libres, details));
  const differents = [...new Map(choses.map((m) => [singulier(plier(m)), m])).values()];
  const compte = vivants.length + differents.length >= 2 && choses.length * 25 >= mots.length;
  return compter([...vivants, ...(compte ? differents : [])]);
}

/* Ce que le créateur demande en toutes lettres : « jeux de mots sur les fruits », « les personnages sont des téléphones »,
   « avec des animaux ». Le mot doit suivre de près : « Personnages : Léa et son chien » n’est pas une demande d’animaux. */
const LIENS = "(?:\\s*:|\\s+(?:sur|autour|de|du|des|les?|la|une?|deux|trois|en|type|sont|seront|tous|toutes)(?![a-z]))*\\s+(?:[dl]')?";
const DEMANDES = [
  new RegExp(`(?:jeux? de mots|blagues?|univers|monde|theme|personnages?|heros|tetes?)${LIENS}([a-z]+)`, 'g'),
  /(?:^|[.:;!?\n]\s*|(?:avec|veux|voudrais|histoire|film|video|drame|serie|episode)\s+)(?:que\s+)?(?:entre\s+)?(?:des?|les|d')\s*(fruits|animaux|robots)(?![a-z])/g,
  /([a-z]+)\s+(?:humanoides?|anthropomorphes?|vivante?s|parlante?s?|qui parlent?)(?![a-z])/g,
];
/** « Pas de jeux de mots… », à deux mots près. « Sans violence et avec des fruits » demande bien des fruits. */
const REFUS = /(?<![a-z])(?:pas|sans|aucune?|jamais|evite|ni)(?:\s+[a-z']+){0,2}\s*$/;
function demander(idee: string) {
  const texte = plier(idee);
  const cites = DEMANDES.flatMap((motif) => [...texte.matchAll(motif)])
    .filter((m) => /^[.:;!?\n]/.test(m[0]) || !REFUS.test(texte.slice(0, m.index)))
    .map((m) => m[1]);
  return themes.flatMap((theme) => {
    const mot = cites.find((m) => trouver([m], theme.etres).length || trouver([m], theme.objets).length);
    return mot ? [{ theme, mot }] : [];
  });
}

/** Un acteur dit environ deux mots et demi par seconde : assez pour un ordre de grandeur, pas pour un minutage. */
export const tempsDeParole = (texte: string) => Math.round(nombreDeMots(texte) / 2.5);

function conseillerDuree(dialogues: string, source: number): Conseil['duree'] {
  // Moins de 60 mots peuvent accompagner un film court comme un film presque muet.
  const parole = nombreDeMots(dialogues) >= 60 ? tempsDeParole(dialogues) : 0;
  const total = Math.round(source) || parole;
  if (!total) return;
  const origine = source ? `Ta vidéo dure ${total} s` : `Tes dialogues se disent en ${total} s environ`;
  if (total < DUREE_MIN) return { format: 'auto', pourquoi: `${origine} : ce format passe la minute que TikTok demande.` };
  if (total > 110) return { format: 'longue', pourquoi: `${origine} : le format long en garde l’essentiel.` };
  if (total >= 90) return { format: 'longue', pourquoi: `${origine} : garde cette longueur.` };
  if (total >= 70 && total <= 80) return { format: 'auto', pourquoi: `${origine} : c’est déjà le format automatique.` };
  return { format: total, pourquoi: `${origine} : garde ce rythme.` };
}

export function conseiller({
  idee = '',
  dialogues = '',
  legende = '',
  duree = 0,
}: {
  idee?: string;
  dialogues?: string;
  legende?: string;
  duree?: number;
}): Conseil {
  const texte = [idee, dialogues, legende].join('\n');
  const mots = texte.match(/[\p{L}]+(?:[’'-][\p{L}]+)*/gu) ?? [];
  const vus = themes.map((theme) => ({ theme, ...sujet(mots, theme) })).sort((a, b) => b.total - a.total);
  const [premier, second] = vus;
  const famille = reperer(mots, proches);
  const conflit = reperer(mots, conflits);
  const rire = reperer(mots, rires);

  const conseil: Conseil = { tons: [], duree: conseillerDuree(dialogues, duree) };
  const demandes = demander(idee);
  const ecrit = (mot: string) => mots.find((m) => singulier(plier(m)) === singulier(mot)) ?? mot;
  const garder = ({ styleId, description, vue }: Theme, pourquoi: string) => {
    conseil.personnage = { styleId, description, vue, pourquoi };
  };
  if (demandes.length) {
    // Deux univers demandés : au créateur de choisir.
    if (demandes.length === 1) garder(demandes[0].theme, `Tu le demandes dans ton idée : ${citer([ecrit(demandes[0].mot)])}.`);
  }
  // Un mot isolé ne fait pas un sujet, et deux sujets à égalité n’en désignent aucun.
  else if (premier.total >= 2 && premier.total >= second.total * 2)
    garder(premier.theme, `Ton histoire parle ${premier.theme.sujet} : ${citer(premier.exemples)}.`);
  else if (premier.total < 2 && famille.total && conflit.total && famille.total + conflit.total >= 3)
    conseil.personnage = {
      styleId: 'drama-classique',
      description: 'Une fraise humanoïde, peau rouge à graines dorées, en tablier de coiffeuse en cuir noir, blessée et rancunière',
      pourquoi: `Un conflit entre proches (${citer([...famille.exemples.slice(0, 1), ...conflit.exemples.slice(0, 1)])}) : ces portraits montrent bien les émotions.`,
    };
  if (conflit.total >= 2) conseil.tons.push({ id: 'drama', pourquoi: `Le conflit est déjà là : ${citer(conflit.exemples)}.` });
  if (rire.total >= 2) conseil.tons.push({ id: 'humour', pourquoi: `Ton histoire joue déjà sur le rire : ${citer(rire.exemples)}.` });
  return conseil;
}

type Reglages = { options: Direction[]; cible?: number };
type Avances = Reglages & { styleId?: string; ctype: string; styleDetail?: string; bible?: unknown; regles?: string[] };
/** Réglages une fois le conseil suivi, ou rien s’il n’y a rien à suivre : un choix déjà fait par le créateur l’emporte toujours. */
export function suivreConseil(ecran: string, conseil: Conseil, { options, cible }: Reglages): Reglages | undefined {
  if (ecran === 'duree') {
    const format = conseil.duree?.format;
    if (!format || format === 'auto' || cible || options.includes('courte') || options.includes('longue')) return;
    return format === 'longue' ? { options: [...options, 'longue'] } : { options, cible: format };
  }
  if (ecran === 'ton' && conseil.tons.length && !options.some(estTon))
    return { options: [...options, ...conseil.tons.map((t) => t.id)], cible };
}

/**
 * Tous les conseils gardés d’un coup, pour aller droit au récapitulatif. Un écran réglé, ou passé avec « Continuer »
 * (`regles`), garde sa réponse, même quand elle est « Automatique ».
 */
export function garderConseils(conseil: Conseil, d: Avances): Reglages & { styleId?: string } {
  const attend = (ecran: string) => !d.regles?.includes(ecran);
  let suite: Reglages = { options: d.options, cible: d.cible };
  for (const ecran of ['duree', 'ton']) if (attend(ecran)) suite = suivreConseil(ecran, conseil, suite) ?? suite;
  const sansStyle = !d.bible && !d.styleId && !d.ctype.trim() && !d.styleDetail?.trim();
  const styleId = attend('personnages') && sansStyle ? conseil.personnage?.styleId : undefined;
  return { ...suite, ...(styleId && { styleId }) };
}
