// Les retours doivent rester attribuables même si une vue change de place dans le parcours.
export function catalogue(vues) {
  const ids = new Set();
  if (!vues.length) throw new Error('Série vide');
  for (const { id } of vues) {
    if (ids.has(id)) throw new Error(`Référence ambiguë : ${id}`);
    ids.add(id);
  }
  const ordre = 'SAIPQMFRD';
  return vues.toSorted((a, b) => ordre.indexOf(a.id[0]) - ordre.indexOf(b.id[0]) || a.id.localeCompare(b.id));
}
