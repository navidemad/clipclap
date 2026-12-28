import { decouperConcepts } from './parse';

/* Après ses trois concepts, l’IA donne le sien (« Mon choix — Le piano fantôme. … »). Posé tel quel sous le dernier, ce conseil
   semblait venir du créateur et parler du mauvais concept. On le range sur celui qu’il nomme, ou nulle part : jamais au hasard. */

const DEBUT =
  /^[ \t]*(?:[#>*_-]+[ \t]*)*(?:mon (?:choix|conseil|préféré|coup de cœur)|ma (?:recommandation|préférence|préférée)|recommandation|je (?:te )?(?:recommande|conseille))(?![\p{L}])/imu;
/** Une phrase qui écarte ou oppose peut citer un concept sans le conseiller. */
const RESERVE = /(?<!\p{L})(?:pas|plutot que|sauf|contrairement|ni|entre|mais)(?!\p{L})/u;
const plier = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/[*_#]/g, '').toLowerCase();
const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Concept nommé par le conseil, par son titre ou son numéro. Rien au moindre doute : plusieurs cités, aucun, ou un seul mais écarté. */
function conceptNomme(conseil: string, concepts: { n: number; title: string }[]) {
  let texte = plier(conseil);
  // Le titre le plus long d’abord : « Le piano fantôme » contient peut-être « Le piano ». Ses points ne coupent plus la phrase.
  for (const { n, title } of concepts.toSorted((a, b) => b.title.length - a.title.length)) {
    const titre = plier(title).replace(/[.!?…\s]+$/, '');
    if (titre) texte = texte.replace(new RegExp(`(?<![\\p{L}\\p{N}])${echapper(titre)}(?![\\p{L}\\p{N}])`, 'gu'), `§${n}§`);
  }
  texte = texte
    .replace(/(?<!\p{L})(?:concept|piste|numero|n°)\s*([1-3])(?!\p{N})/gu, '§$1§')
    .replace(/(?<!\p{L})l[ea]\s+([1-3])(?=\s*(?:[.,;:—–]|$))/gmu, '§$1§')
    .trim();
  const uniques = (motif: RegExp, dans: string) => new Set([...dans.matchAll(motif)].map((m) => Number(m[1])));
  // Une liste qui commente les concepts un par un n’en désigne aucun par sa première ligne.
  if (uniques(/(?:^|[.!?…\n])[\s>\d).«"-]*(?:l[ea]\s+)?§([1-3])§/g, texte).size > 1) return;
  const phrase = texte.split(/[.!?…\n](?:\s|$)/)[0];
  const direct = phrase.match(/^[\s«"]*(?:l[ea]\s+)?§([1-3])§(?:[\s«"():,—–-]*§\1§)*[\s»")]*(?:[:;(—–]|$)/);
  if (direct) return Number(direct[1]);
  const [seul, autre] = uniques(/§([1-3])§/g, phrase);
  return autre || RESERVE.test(phrase) ? undefined : seul;
}

/** Les trois concepts, avec le conseil de l’IA sur celui qu’elle nomme. `apres` : ce qui reste à lire sous la liste, mot pour mot. */
export function conceptsConseilles(texte: string) {
  const lus = decouperConcepts(texte);
  if (!lus) return;
  const { avant } = lus;
  const concepts: ((typeof lus.concepts)[number] & { conseil?: string })[] = lus.concepts;
  const dernier = concepts[concepts.length - 1];
  // La première ligne est le titre du concept : « Mon choix » peut en être un.
  const corps = dernier.texte.indexOf('\n') + 1;
  const debut = corps ? dernier.texte.slice(corps).search(DEBUT) : -1;
  if (debut < 0) return { avant, concepts, apres: '' };
  const bloc = dernier.texte.slice(corps + debut).trim();
  const liste = concepts.with(-1, { ...dernier, texte: dernier.texte.slice(0, corps + debut).trim() });
  const reste = bloc.replace(DEBUT, '');
  const dit = reste.replace(/^[\s:—–.-]*(?:\*\*|__)?[\s:—–.-]*/, '');
  const n = conceptNomme(dit, liste);
  if (!n) return { avant, concepts: liste, apres: bloc };
  // « Ma recommandation : … » se retire, l’étiquette le dit. « Je recommande le concept 2 » est une phrase : elle reste entière.
  const titre = /^[\s*_]*(?:[:—–.-]|\n)/.test(reste);
  const [raison, ...suite] = (titre ? dit : bloc).split(/\n\s*\n/);
  const conseil = (raison.match(/\*\*/g)?.length ?? 0) % 2 ? raison.replaceAll('**', '') : raison;
  return { avant, concepts: liste.map((c) => (c.n === n ? { ...c, conseil } : c)), apres: suite.join('\n\n').trim() };
}
