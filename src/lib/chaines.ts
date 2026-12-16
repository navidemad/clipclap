export const langues = { FR: 'Français', ES: 'Espagnol', PT: 'Portugais', EN: 'Anglais' };
type Langue = keyof typeof langues;
export const limite = 16000;

// Ne jamais utiliser un lien fourni par un fichier comme destination dans Electron.
export function lireChaines(texte: string) {
  if (texte.length > limite) throw new Error('Liste trop longue. Garde moins de 16 000 caractères.');
  const comptes = new Map<string, Langue>();
  for (const [i, ligne] of texte.split(/\r?\n/).entries()) {
    if (!ligne.trim()) continue;
    const match = /^(FR|ES|PT|EN)\s+@?([a-z0-9._]{1,24})$/i.exec(ligne.trim());
    if (!match || match[2].endsWith('.') || match[2].includes('..'))
      throw new Error(`Ligne ${i + 1} incorrecte. Écris par exemple FR @ma_chaine.`);
    const nom = match[2].toLowerCase();
    const langue = match[1].toUpperCase() as Langue;
    if (comptes.has(nom) && comptes.get(nom) !== langue) throw new Error(`Ligne ${i + 1} en double. Garde une seule langue pour @${nom}.`);
    comptes.set(nom, langue);
  }
  const groupes = (Object.keys(langues) as Langue[]).map((code) => ({
    code,
    titre: langues[code],
    noms: [...comptes.keys()].filter((nom) => comptes.get(nom) === code).sort(),
  }));
  const normalise = groupes.flatMap(({ code, noms }) => noms.map((nom) => `${code} @${nom}`)).join('\n');
  if (normalise.length > limite) throw new Error('Liste trop longue. Retire quelques chaînes.');
  return { groupes, total: comptes.size, texte: normalise };
}

export async function chargerChaines() {
  const { chaines } = await window.studio.stockage.lire('chaines');
  if (chaines === undefined) return lireChaines('');
  if (!chaines || typeof chaines !== 'object' || !('texte' in chaines) || typeof chaines.texte !== 'string')
    throw new Error('Liste illisible.');
  return lireChaines(chaines.texte);
}
