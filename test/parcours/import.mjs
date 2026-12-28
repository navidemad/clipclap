import { readdir } from 'node:fs/promises';

// Un seul compteur dans app.mjs pour tous les écrans. Chaque partie de la CI doit inscrire les tests dans le même ordre.
const ecrans = (await readdir(new URL('./ecrans/', import.meta.url))).filter((nom) => nom.endsWith('.mjs')).sort();
if (!ecrans.length) throw new Error('Aucun parcours Electron trouvé');
for (const nom of ecrans) await import(`./ecrans/${nom}`);
