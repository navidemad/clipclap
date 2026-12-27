// Le moteur et la file affichée suivent le même ordre : celui du film, sauf quand une image en attend une autre.
export function jobOrder<Job extends { out: string; refs: string[] }>(list: Job[], ready: Record<string, unknown>) {
  const pending = new Map<string, Job>();
  for (const j of list) if (!ready[j.out]) pending.set(j.out, j);
  const queue: Job[] = [];
  const suivante = () => [...pending.values()].find((j) => !j.refs.some((r) => pending.has(r)));
  for (let j = suivante(); j; j = suivante()) {
    pending.delete(j.out);
    queue.push(j);
  }
  return { queue, pending };
}
