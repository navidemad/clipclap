/** Le pont borne chaque demande à 300 vidéos ; l'archive en compte davantage. */
export async function parLots<T>(ids: string[], lire: (lot: string[]) => Promise<Record<string, T>>) {
  const lots: Promise<Record<string, T>>[] = [];
  for (let i = 0; i < ids.length; i += 300) lots.push(lire(ids.slice(i, i + 300)));
  return Object.assign({}, ...(await Promise.all(lots))) as Record<string, T>;
}
