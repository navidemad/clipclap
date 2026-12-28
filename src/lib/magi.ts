import { raccords } from './continuity';
import type { Bords } from './coupe';
import { nombreMots, tempsParole } from './dialogueCheck';
import { dialoguePattern, etiquette, norm, type Package, parlant, repliques, type Scene } from './parse';
import type { Timing } from './timing';

/** Prompts communs à Happy Wan et à Magi 2, dans les limites de Magi 2, les plus strictes (doc du 23 décembre 2026). */
export const IMAGES_MAX = 10;
export const TEXTE_MAX = 15000;

export interface PromptMagi {
  texte: string;
  /** Empreinte de ce qui a servi à l'écrire. Différente, le prompt ne décrit plus la scène. */
  source: string;
  modifie?: true;
}
/** `scene:3`, `char:MAELLE` ou `raccord:2`. L'ordre fait foi : la première image est @Image1. */
export type Reference = { cle: string; nom: string };

// Citer un texte entre guillemets hors de la TIMELINE ferait dire au modèle autre chose que le scénario.
const citations = (texte: string) => [...texte.matchAll(/["“”«]\s*([^"“”«»]*?)\s*["“”»]/g)].map((m) => m[1]);
const timeline = (texte: string) => texte.match(/^TIMELINE\s*:([\s\S]*?)(?=^SOUND\s*:|(?![\s\S]))/m)?.[1] ?? '';

const voices = (texte: string) => texte.match(/^VOICES\s*:([\s\S]*?)(?=^(?:AUDIO|TIMELINE)\s*:)/m)?.[1] ?? '';
// Des guillemets hors de la TIMELINE passeraient pour une parole.
const sansGuillemets = (texte: string) => texte.replace(/["“”«»]/g, '').trim();

/** Voix des personnages qui parlent dans la scène, à recopier telles quelles. */
export function voixParlees(pkg: Pick<Package, 'chars'>, scene: Pick<Scene, 'vid'>) {
  const chars = [...scene.vid.matchAll(dialoguePattern)].map((m) => parlant(etiquette(m[0]), pkg.chars));
  return [...new Set(chars)].flatMap((c) => (norm(c?.voice ?? '') && c ? [{ nom: c.name, voix: sansGuillemets(c.voice) }] : []));
}

/** Ce qui empêche l'envoi, y compris après une retouche à la main. */
export function erreurPrompt(texte: string, images: number) {
  if (!texte.trim()) return 'Écris la consigne vidéo de la scène.';
  if (texte.length > TEXTE_MAX) return `Raccourcis la consigne vidéo : ${texte.length} caractères pour ${TEXTE_MAX} au maximum.`;
  const absente = [...texte.matchAll(/@Image(\d+)/gi)].find((m) => +m[1] < 1 || +m[1] > images);
  if (absente) return `${absente[0]} ne correspond à aucune image jointe. Utilise @Image1 à @Image${images}.`;
  return '';
}

/** Le créateur peut aussi corriger un texte déjà enregistré sans relancer l’écriture. */
export class DefautPrompt extends Error {
  readonly raison: string;
  constructor(raison: string, conseil = raison) {
    super(`Consigne vidéo incomplète : ${raison}. Relance l’écriture.`);
    this.raison = conseil;
  }
}

const PREMIERE_SCENE = 'aucune, première scène';
/** Silence toléré avant la première réplique du film, en secondes. */
const SILENCE_OUVERTURE = 0.3;
const secondesFr = new Intl.NumberFormat('fr', { maximumFractionDigits: 2 });

/** Contrôle la réponse de l'IA : une réplique changée ou un plan trop court coûterait une vidéo payante.
 * `ouverture` : la scène ouvre le film, sa première réplique doit retenir le spectateur tout de suite. */
export function lirePrompt(
  reponse: string,
  scene: Pick<Scene, 'dur' | 'vid'>,
  images: number,
  voix: ReturnType<typeof voixParlees> = [],
  ouverture = false,
) {
  const texte = reponse
    .trim()
    .replace(/^```\w*\s*\n/, '')
    .replace(/\n```$/, '')
    .trim();
  const refus = (raison: string) => new DefautPrompt(raison);
  const erreur = erreurPrompt(texte, images);
  if (erreur) throw refus(erreur.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase()));
  const plans = timeline(texte);
  if (!/^IMAGES\s*:/.test(texte) || !plans.trim() || !/^QUALITY\s*:/m.test(texte)) throw refus('il manque une rubrique');
  for (let i = 1; i <= images; i++) if (!new RegExp(`@Image${i}(?!\\d)`).test(texte)) throw refus(`l’image ${i} n’est pas utilisée`);
  // Une réplique peut couvrir deux plans : comparer la suite des paroles, pas leur découpage.
  if (norm(citations(plans).join(' ')) !== norm(repliques(scene.vid).join(' ')))
    throw refus('les répliques ne sont pas celles du scénario');
  // Chaque scène est écrite à part : une voix reformulée changerait de timbre d'une vidéo à l'autre.
  const lignes = ` ${norm(voices(texte))} `;
  const perdue = voix.find((v) => !lignes.includes(` ${norm(v.voix)} `));
  if (perdue) throw refus(`la voix de ${perdue.nom} n’est pas celle de sa fiche`);
  const reperes = [...plans.matchAll(/\[\s*(\d+(?:\.\d+)?)\s*s?\s*[-–—]\s*(\d+(?:\.\d+)?)\s*s?\s*\]/g)];
  const temps = reperes.map((m) => [+m[1], +m[2]]);
  const suivis = temps.every(([debut, fin], i) => fin > debut && debut === (i ? temps[i - 1][1] : 0));
  if (!temps.length || !suivis || temps[temps.length - 1][1] !== scene.dur)
    throw refus(`les plans ne couvrent pas les ${scene.dur} secondes`);
  const debutParole = plansParles(texte)[0]?.start ?? 0;
  if (ouverture && debutParole > SILENCE_OUVERTURE) {
    const defaut = `le film commence par ${secondesFr.format(debutParole)} s sans parole`;
    // Sans le mot « réplique » : l'écran du prix proposerait de changer le texte, alors que seul le découpage est en cause.
    throw new DefautPrompt(defaut, `${defaut}. Réécris la consigne vidéo pour faire parler dès la première image`);
  }
  // Une réplique pressée se dit mal, et seule une nouvelle vidéo payante la corrige.
  const secondes = tempsParole(scene);
  const parMot = repliques(scene.vid).flatMap((r, i) => Array<number>(nombreMots(r)).fill(secondes[i] / nombreMots(r)));
  for (const [i, [debut, fin]] of temps.entries()) {
    const plan = plans.slice(reperes[i].index, reperes[i + 1]?.index);
    const mots = citations(plan).reduce((n, c) => n + nombreMots(c), 0);
    const voulu = parMot.splice(0, mots).reduce((a, b) => a + b, 0);
    // Dix pour cent de marge : les plans s'écrivent au dixième de seconde.
    if (fin - debut < voulu * 0.9) {
      throw new DefautPrompt(
        `la réplique qui commence à ${debut} s manque de temps`,
        `à ${secondesFr.format(debut)} s, la réplique a ${secondesFr.format(fin - debut)} s pour être dite. Prévois ${secondesFr.format(Math.ceil(voulu * 10 - 1e-6) / 10)} s`,
      );
    }
  }
  return texte;
}

const plansPrevus = (texte: string) =>
  timeline(texte)
    .split(/(?=\[\s*\d+(?:\.\d+)?\s*s?\s*[-–—])/)
    .flatMap((plan) => {
      const temps = plan.match(/^\[\s*(\d+(?:\.\d+)?)\s*s?\s*[-–—]\s*(\d+(?:\.\d+)?)/);
      return temps ? [{ start: +temps[1], end: +temps[2], parle: citations(plan).length > 0 }] : [];
    });

/** Premier et dernier plans prévus sans parole : un geste demandé, que la coupe des blancs doit laisser au film. */
export function bordsMuets(texte = ''): Bords {
  const plans = plansPrevus(texte);
  return { debut: plans[0]?.parle === false, fin: plans.at(-1)?.parle === false };
}
/** Moments où le prompt prévoit une réplique, en secondes. */
export const plansParles = (texte = ''): Timing[] => plansPrevus(texte).flatMap(({ parle, start, end }) => (parle ? [{ start, end }] : []));
/** Instants où le prompt demande de changer de plan, en secondes. */
export const coupesPrevues = (texte = '') =>
  plansPrevus(texte)
    .slice(1)
    .map(({ start }) => start);

export function promptsValides(value: unknown) {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([n, p]) => /^\d+$/.test(n) && typeof p?.texte === 'string' && p.texte.length <= TEXTE_MAX && typeof p.source === 'string',
    )
  );
}

export const plansPrecedents = (texte = '') => sansGuillemets(timeline(texte));

/** `precedent` : prompt déjà écrit pour la scène d'avant, pour ne pas refaire le même plan fort. */
export function donneesMagi(pkg: Package, n: number, images: Reference[], precedent = '') {
  const plans = plansPrecedents(precedent);
  const i = pkg.scenes.findIndex((s) => s.n === n);
  const scene = pkg.scenes[i];
  const avant = pkg.scenes[i - 1];
  const presents = new Set(images.map((r) => r.cle));
  return {
    titre: scene.title,
    duree: scene.dur,
    images: images.map((r, k) => `@Image${k + 1} : ${r.nom}`),
    ...(scene.change && { ce_qui_change: scene.change }),
    scene_precedente: avant ? { titre: avant.title, ...(avant.change && { ce_qui_change: avant.change }) } : PREMIERE_SCENE,
    ...(plans && { plans_precedents: plans }),
    personnages: pkg.chars
      .filter((c) => presents.has(`char:${norm(c.name)}`) || (c.tag && scene.vid.includes(c.tag)))
      .map((c) => ({ nom: c.name, description: c.desc, etiquette: c.tag, voix: sansGuillemets(c.voice), jeu: c.jeu, univers: c.univers })),
    raccords: raccords(pkg.scenes)
      .filter((r) => r.n === n)
      .map((r) => ({ objet: r.nom, ...(r.avant && { fin_precedente: r.avant.fin }), depart: r.debut, arrivee: r.fin })),
    repliques: repliques(scene.vid),
    // Arrondi vers le haut : la consigne demande au moins ce temps.
    secondes_par_replique: tempsParole(scene).map((t) => Math.ceil(t * 10 - 1e-6) / 10),
    consigne: scene.vid,
  };
}
