import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const baremes = { critique: 40, audit: 20 };
const lire = (fichier) => JSON.parse(readFileSync(fichier, 'utf8'));

export function historique(racine, afficher = false) {
  const tableau = [];
  const lignes = [
    '# Revues de ClipClap',
    '',
    'Écarts par rapport à la revue complète précédente. Un astérisque indique des modifications locales.',
    '',
    '| Date UTC | Plaquette | Vues | Critique /40 | Audit /20 | Détails |',
    '|---|---|---:|---:|---:|---|',
  ];
  let precedente;
  for (const id of readdirSync(racine).sort()) {
    const fichier = join(racine, id, 'resultats.json');
    if (!existsSync(fichier)) continue;
    const revue = lire(fichier);
    const date = revue.date.slice(0, 19).replace('T', ' ');
    const ligne = { 'Date UTC': date, Révision: revue.revision + (revue.modifie ? '*' : ''), Vues: revue.vues };
    const valides = {};
    const notes = Object.entries(baremes).map(([mode, maximum]) => {
      const colonne = `${mode} /${maximum}`;
      ligne[colonne] = '—';
      const resultat = revue[mode];
      if (!resultat) return '—';
      // Les premières archives importées ne consignaient pas les lectures.
      const { note, captures } = resultat;
      if (
        !Number.isInteger(note) ||
        note < 0 ||
        note > maximum ||
        !((captures === undefined && revue.origine) || (Array.isArray(captures) && captures.length)) ||
        !existsSync(join(racine, id, `${mode}.md`))
      )
        return '—';
      valides[mode] = resultat;
      const delta = precedente ? resultat.note - precedente[mode].note : 0;
      const ecart = precedente ? ` (${delta > 0 ? '+' : ''}${delta})` : '';
      const suffixe = ecart + (resultat.refus ? ' ⚠️' : '');
      ligne[colonne] = resultat.note + suffixe;
      return `[${resultat.note}](${id}/${mode}.md)${suffixe}`;
    });
    tableau.push(ligne);
    const lien = `[${revue.revision}${revue.modifie ? '\\*' : ''}](${id}/Studio.html)`;
    lignes.push(`| ${date} | ${lien} | ${revue.vues} | ${notes.join(' | ')} | [Métadonnées](${id}/resultats.json) |`);
    if (valides.critique && valides.audit) precedente = valides;
  }
  const texte = [...lignes, '', '⚠️ L’agent signale des refus d’outils. Vérifier les limites dans le rapport.', ''].join('\n');
  const chemin = join(racine, 'historique.md');
  writeFileSync(chemin, texte);
  if (afficher) {
    if (tableau.length) console.table(tableau);
    else console.log('Aucune revue enregistrée.');
    console.log(`Comparaison dans ${chemin}`);
  }
  return texte;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const racine = join(homedir(), '.clipclap', 'revues');
  mkdirSync(racine, { recursive: true, mode: 0o700 });
  historique(racine, true);
}
