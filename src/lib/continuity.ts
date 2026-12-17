import { norm, type Package } from './parse';

// Les champs de voix décrivent les personnages, pas les dialogues d’une scène passée.
export function castFor(pkg: Package, n: number, refs: string[]) {
  const scene = pkg.scenes.find((s) => s.n === n);
  if (!scene) return '';
  const words = ` ${norm(scene.vid)} `;
  return pkg.chars
    .filter((c) => refs.includes(`char:${norm(c.name)}`) || (c.tag && words.includes(` ${norm(c.tag)} `)))
    .map((c) => [c.name, c.tag, c.desc, c.voice, c.jeu].filter(Boolean).join(' — '))
    .join('\n');
}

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
    (raccords ?? []).map(({ nom, debut, fin }) => {
      const cle = norm(nom);
      const avant = etats.get(cle);
      const ecart = avant && norm(avant.fin) !== norm(debut) ? avant : undefined;
      etats.set(cle, { n, fin });
      return { n, nom, debut, fin, ecart };
    }),
  );
}

export function raccordPrompt(pkg: Package, n: number, video: boolean) {
  const lignes = raccords(pkg.scenes)
    .filter((r) => r.n === n)
    .map((r) => {
      const debut = r.ecart?.fin ?? r.debut;
      return video ? `${r.nom} · départ = ${debut} · arrivée = ${r.fin}` : `${r.nom} · départ = ${debut}`;
    });
  return lignes.length ? ['Raccords prioritaires à respecter', ...lignes].join('\n') : '';
}
