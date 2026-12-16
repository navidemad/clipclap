// Uniquement le jeu synthétique de qualification, jamais le jeton du compte.
import { lireRadar } from './lecture.mjs';

const lignes = await lireRadar(process.env.RADAR_FIXTURE_URL);
if (lignes.length !== 24 || new Set(lignes.map((x) => x.auteur)).size !== 4) throw new Error('Lot incomplet');
for (const [i, debut] of lignes.slice(0, 12).entries()) {
  const fin = lignes[i + 12];
  if (
    debut.video !== fin.video ||
    debut.auteur !== fin.auteur ||
    fin.vues - debut.vues !== i + 1 ||
    Date.parse(fin.releve) - Date.parse(debut.releve) !== 3600000
  )
    throw new Error('Progression incohérente');
}
console.log(process.platform, '· 4 chaînes fictives, 12 vidéos, 24 observations et 12 progressions vérifiées');
