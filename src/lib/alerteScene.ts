/** Moments cités par une alerte (« vers 1,6 s et 4,4 s »), en secondes, pour y placer la lecture. */
export function momentsAlerte(constats: string[]) {
  const moments = constats.flatMap((constat) => {
    const [, liste = ''] = /\bvers\s+((?:\d+(?:[.,]\d+)?\s*s(?:, | et )?)+)/i.exec(constat) ?? [];
    return [...liste.matchAll(/\d+(?:[.,]\d+)?/g)].map(([t]) => Number(t.replace(',', '.')));
  });
  return [...new Set(moments)].sort((a, b) => a - b);
}
