// Les retours doivent rester attribuables même si une vue change de place dans le parcours.
export function catalogue(grand, compact) {
  const ids = new Set();
  if (!grand.length || grand.length !== compact.length) throw new Error('Série incomplète');
  const vues = grand.map(({ id, titre, source, capture }, i) => {
    const autre = compact[i];
    if (ids.has(id) || autre.id !== id || autre.titre !== titre || autre.source !== source) throw new Error(`Référence ambiguë : ${id}`);
    ids.add(id);
    return { id, titre, source, captures: { 1440: capture, 1180: autre.capture } };
  });
  const ordre = 'SAIPQMFRD';
  return vues.sort((a, b) => ordre.indexOf(a.id[0]) - ordre.indexOf(b.id[0]) || a.id.localeCompare(b.id));
}
