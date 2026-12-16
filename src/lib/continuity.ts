import { norm, type Package } from './parse';

// Les champs de voix décrivent les personnages, pas les dialogues d’une scène passée.
export function castFor(pkg: Package, n: number, refs: string[]) {
  const scene = pkg.scenes.find((s) => s.n === n);
  if (!scene) return '';
  const words = ` ${norm(scene.vid)} `;
  return pkg.chars
    .filter((c) => refs.includes(`char:${norm(c.name)}`) || (c.tag && words.includes(` ${norm(c.tag)} `)))
    .map((c) => [c.name, c.tag, c.desc, c.voice].filter(Boolean).join(' — '))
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
