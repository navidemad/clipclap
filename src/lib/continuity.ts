import { norm, type Package } from './parse';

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
