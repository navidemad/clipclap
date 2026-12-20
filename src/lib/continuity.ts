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

// Chaque élément garde son dernier état connu, même hors champ pendant plusieurs scènes.
export function raccords(scenes: Package['scenes']) {
  const etats = new Map<string, { n: number; fin: string }>();
  return scenes.flatMap(({ n, raccords }) =>
    (raccords ?? []).map(({ nom, debut, fin, principal }) => {
      const cle = norm(nom);
      const avant = etats.get(cle);
      const ecart = avant && norm(avant.fin) !== norm(debut) ? avant : undefined;
      etats.set(cle, { n, fin });
      return { n, nom, debut, fin, ecart, principal };
    }),
  );
}

export function raccordPrompt(pkg: Package, n: number) {
  const lignes = raccords(pkg.scenes)
    .filter((r) => r.n === n)
    .map((r) => {
      const debut = r.ecart?.fin ?? r.debut;
      const etat = `${r.nom} · départ = ${debut}`;
      return r.principal ? `Action principale · ${etat}. Cadre ce point de contact et garde le geste à venir pour la vidéo.` : etat;
    });
  return lignes.length ? ['Raccords prioritaires à respecter', ...lignes].join('\n') : '';
}

export function raccordPrincipal(pkg: Package, n: number) {
  const r = raccords(pkg.scenes).find((r) => r.n === n && r.principal);
  if (r) return { nom: r.nom, debut: r.ecart?.fin ?? r.debut, fin: r.fin };
}
