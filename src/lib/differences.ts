/** Un bout de texte, signalé quand l’autre version ne le contient pas. */
export interface Morceau {
  texte: string;
  change: boolean;
}

/** Éléments communs aux deux listes, dans l’ordre (plus longue suite commune). Rend `true` pour ceux qui restent. */
function communs(a: string[], b: string[]): [boolean[], boolean[]] {
  const garde: [boolean[], boolean[]] = [a.map(() => false), b.map(() => false)];
  let debut = 0;
  while (debut < a.length && debut < b.length && a[debut] === b[debut]) {
    garde[0][debut] = garde[1][debut] = true;
    debut++;
  }
  const m = a.length - debut;
  const n = b.length - debut;
  const table = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      table[i][j] = a[debut + i] === b[debut + j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  for (let i = 0, j = 0; i < m && j < n; )
    if (a[debut + i] === b[debut + j]) garde[0][debut + i++] = garde[1][debut + j++] = true;
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  return garde;
}

function morceaux(mots: string[], gardes: boolean[]) {
  const suite: Morceau[] = [];
  const ajouter = (texte: string, change: boolean) => {
    const dernier = suite.at(-1);
    if (dernier?.change === change) dernier.texte += texte;
    else if (texte) suite.push({ texte, change });
  };
  for (const [i, mot] of mots.entries()) {
    // L’espace qui suit le dernier mot changé n’est pas marquée : barrée ou colorée, elle se lirait comme un mot.
    const fini = !gardes[i] && gardes[i + 1] !== false;
    ajouter(fini ? mot.trimEnd() : mot, !gardes[i]);
    if (fini) ajouter(mot.slice(mot.trimEnd().length), false);
  }
  return suite;
}

const AUTOUR = 10;
/** Garde quelques mots autour de chaque changement : le reste, identique, noierait ce qu’il y a à lire. */
export function abreger(suite: Morceau[]): Morceau[] {
  return suite.map((m, i) => {
    const mots = m.texte.match(/\s*\S+/g) ?? [];
    const debut = i > 0 ? AUTOUR : 0;
    const fin = i < suite.length - 1 ? AUTOUR : 0;
    if (m.change || suite.length === 1 || mots.length <= debut + fin + 2) return m;
    // Les espaces aux deux bouts séparent des mots changés voisins : ils restent.
    const tete = debut ? `${mots.slice(0, debut).join('')} ` : '';
    const queue = fin ? ` ${mots.slice(-fin).join('').trimStart()}${m.texte.slice(m.texte.trimEnd().length)}` : '';
    return { ...m, texte: `${tete}…${queue}` };
  });
}

/** Les seuls passages qui changent, ligne par ligne puis mot par mot. Une version vide veut dire ajouté ou retiré. */
export function passagesChanges(avant: string, apres: string) {
  const lignes = [avant.split('\n'), apres.split('\n')] as const;
  const gardes = communs(...lignes);
  const passages: { avant: Morceau[]; apres: Morceau[] }[] = [];
  let i = 0;
  let j = 0;
  while (i < lignes[0].length || j < lignes[1].length) {
    const retires: string[] = [];
    const ajoutes: string[] = [];
    while (i < lignes[0].length && !gardes[0][i]) retires.push(lignes[0][i++]);
    while (j < lignes[1].length && !gardes[1][j]) ajoutes.push(lignes[1][j++]);
    const mots = [retires, ajoutes].map(
      (l) =>
        l
          .join('\n')
          .trim()
          .match(/\S+\s*/g) ?? [],
    );
    if (mots[0].length || mots[1].length) {
      const [a, b] = communs(
        mots[0].map((mot) => mot.trim()),
        mots[1].map((mot) => mot.trim()),
      );
      passages.push({ avant: morceaux(mots[0], a), apres: morceaux(mots[1], b) });
    }
    i++;
    j++;
  }
  return passages;
}
