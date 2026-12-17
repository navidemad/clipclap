// Le moteur et la file affichée suivent le même ordre de dépendances.
export function jobOrder<Job extends { out: string; refs: string[] }>(list: Job[], ready: Record<string, unknown>) {
  const pending = new Map<string, Job>();
  for (const j of list) if (!ready[j.out]) pending.set(j.out, j);
  const consumers = new Map<string, Job[]>();
  const missing = new Map<Job, number>();
  const queue: Job[] = [];
  for (const j of pending.values()) {
    const deps = j.refs.filter((r) => pending.has(r));
    missing.set(j, deps.length);
    if (!deps.length) queue.push(j);
    for (const r of deps) {
      const children = consumers.get(r) ?? [];
      children.push(j);
      consumers.set(r, children);
    }
  }
  for (const j of queue) {
    pending.delete(j.out);
    for (const child of consumers.get(j.out) ?? []) {
      const left = (missing.get(child) ?? 1) - 1;
      missing.set(child, left);
      if (!left) queue.push(child);
    }
  }
  return { queue, pending };
}
