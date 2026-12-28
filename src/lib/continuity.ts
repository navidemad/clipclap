import { direction, norm, type Package } from './parse';

// L’ordre du montage peut différer des numéros, notamment dans les reprises.
export function continuitySource(pkg: Package, n: number) {
  const index = pkg.scenes.findIndex((s) => s.n === n);
  if (index <= 0) return;
  const scene = pkg.scenes[index];
  const decor = norm(scene.cont);
  if (decor.includes('NOUVEAU DECOR')) return;
  const target = decor.match(/SCENE (\d+)/);
  const prior = pkg.scenes.slice(0, index);
  if (target) return prior.find((s) => s.n === Number(target[1]))?.n;
  const last = prior.at(-1);
  if (
    last &&
    (decor.includes('MEME DECOR') || pkg.chars.some((c) => [last, scene].every((s) => ` ${norm(s.refs)} `.includes(` ${norm(c.name)} `))))
  )
    return last.n;
}

// Une scène citée pour comparer (« plus visible qu’en scène 5 ») n’est pas une image à joindre.
// Seules comptent celles que la ligne désigne, hors parenthèses et avant « Ce qui change ».
export function scenesDecor(text: string) {
  const lu = text.replace(/\([^()]*\)/g, ' ').replace(/Ce qui change[^\n]*/gi, ' ');
  const designe = lu.match(/(?:m[êe]me d[ée]cor|images?\b)[^—·+;\n]*/gi);
  // Une formulation libre (« Identique à la scène 2 ») reste comprise, sauf si le décor est annoncé nouveau.
  const source = designe?.join('\n') ?? (/nouveau d[ée]cor/i.test(lu) ? '' : lu);
  return [...new Set([...source.matchAll(/SC[ÈE]NE\s+(\d+)/gi)].map((m) => Number(m[1])))];
}

// Chaque élément garde son dernier état connu, même hors champ pendant plusieurs scènes.
export function raccords(scenes: Package['scenes']) {
  const etats = new Map<string, { n: number; fin: string }>();
  return scenes.flatMap(({ n, raccords }) =>
    (raccords ?? []).map(({ nom, debut, fin, principal }) => {
      const cle = norm(nom);
      const avant = etats.get(cle);
      // Deux formulations du même état se valent : montrer les deux, sans décider à la place du modèle.
      etats.set(cle, { n, fin });
      return { n, nom, debut, fin, avant: avant && norm(avant.fin) !== norm(debut) ? avant : undefined, principal };
    }),
  );
}

const DEUX_ETATS =
  'Quand un élément a deux états, pars de la fin de la scène précédente si les deux disent la même chose ou se contredisent. Suis le départ seulement si le prompt montre que l’élément a changé entre les deux scènes.';
export function raccordPrompt(pkg: Package, n: number) {
  const suivis = raccords(pkg.scenes).filter((r) => r.n === n);
  if (!suivis.length) return '';
  const lignes = suivis.map((r) => {
    const etat = `${r.nom} · départ = ${r.debut}${r.avant ? ` · fin de la scène ${r.avant.n} = ${r.avant.fin}` : ''}`;
    return r.principal ? `Action principale · ${etat}. Cadre ce point de contact et garde le geste à venir pour la vidéo.` : etat;
  });
  return ['Raccords prioritaires à respecter', ...(suivis.some((r) => r.avant) ? [DEUX_ETATS] : []), ...lignes].join('\n');
}

export function raccordPrincipal(pkg: Package, n: number) {
  const r = raccords(pkg.scenes).find((r) => r.n === n && r.principal);
  if (r) return { nom: r.nom, ...(r.avant && { fin_precedente: r.avant.fin }), debut: r.debut, fin: r.fin };
}

/** Proposer seulement un retour explicite dans un lieu resté identique.
 * Deux plans consécutifs peuvent poursuivre un geste même sans objet suivi. */
export function decorStable(pkg: Package, n: number, texte: string, rang: number) {
  const parent = continuitySource(pkg, n);
  const a = pkg.scenes.findIndex((s) => s.n === parent);
  const b = pkg.scenes.findIndex((s) => s.n === n);
  if (a < 0 || b <= a + 1) return;
  const avant = pkg.scenes[a],
    scene = pkg.scenes[b];
  const lieux = scenesDecor(scene.cont);
  if (
    !norm(scene.cont).startsWith('MEME DECOR ') ||
    lieux.length !== 1 ||
    lieux[0] !== parent ||
    direction(avant).mode === 'action' ||
    direction(scene).mode === 'action'
  )
    return;
  // Le dernier fichier doit servir uniquement au décor, jamais dans les plans eux-mêmes.
  const refs = [...texte.matchAll(/@Image(\d+)\b/gi)].filter((m) => Number(m[1]) === rang);
  if (
    refs.length !== 1 ||
    !new RegExp(`^@Image${rang}\\s*=\\s*previous state of the place, continuity only, never a shot to reproduce\\.`, 'im').test(texte)
  )
    return;
  const suivis = avant.raccords;
  if (!suivis?.length || suivis.some((r) => r.principal || !norm(r.nom) || !r.debut || r.debut !== r.fin)) return;
  let repere: string | undefined;
  for (const r of suivis) {
    for (const plan of pkg.scenes.slice(a + 1, b + 1)) {
      for (const objet of plan.raccords ?? []) {
        if (norm(objet.nom) !== norm(r.nom)) continue;
        if (objet.principal || objet.debut !== r.fin || objet.fin !== r.fin) return;
        if (plan === scene) repere = r.nom;
      }
    }
  }
  return repere;
}
