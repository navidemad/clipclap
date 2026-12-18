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

// À partir de 1 400 px de fenêtre, le bandeau ne garde que les étapes de la phase en cours (DESIGN.md, « Étapes du film »).
// Les deux largeurs doivent donc différer dans cette liste seulement : le reste de l’arbre reste comparé.
export function memeArbre(arbre) {
  const lignes = [];
  let liste = -1;
  for (const ligne of arbre.split('\n')) {
    const retrait = ligne.search(/\S/);
    if (liste >= 0 && retrait > liste) continue;
    liste = /^\s*- list "Étapes du film"/.test(ligne) ? retrait : -1;
    lignes.push(ligne);
  }
  return lignes.join('\n');
}
