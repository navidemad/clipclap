// Journal d’une suite lancée par un agent : tout va dans un fichier, l’écran ne montre que les étapes puis le bilan.
// Sans lui, chaque session redirigeait la sortie à la main, et une commande ajoutée après la suite cachait son échec.
import { closeSync, mkdirSync, openSync, readSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

const uniques = (liste) => [...new Set(liste)];
const nombre = (n) => n.toLocaleString('fr-FR');
const somme = (texte, mot) => [...texte.matchAll(new RegExp(`^ℹ ${mot} (\\d+)$`, 'gm'))].reduce((n, m) => n + Number(m[1]), 0);

// Ce qui se lit pendant la suite : les étapes, et les phrases qui demandent un geste.
const AVIS =
  /^(Cette branche touche l’app installée|Commite puis lance|Base origin\/main introuvable|Paquets vérifiés dans|Diagnostics gardés dans)/;
export const aMontrer = (ligne) => AVIS.test(ligne) || /^\$ (?!node scripts\/ci\/tour\.mjs)/.test(ligne);

/** Tests en échec, une fois chacun : `node:test` les nomme deux fois, Vitest aussi. */
export function echecs(texte) {
  const node = [...texte.matchAll(/^\s*✖ (?!failing tests:)(.+?)(?: \([\d.]+ms\))?$/gm)].map((m) => m[1]);
  const vitest = [...texte.matchAll(/^\s*FAIL\s+(.+)$/gm)].map((m) => m[1].trim());
  return uniques([...node, ...vitest]);
}

/** Les dernières lignes utiles de l’étape arrêtée, quand aucun test n’est en cause (lint, types, build). */
export function finUtile(texte, limite = 30) {
  const lignes = texte.trimEnd().split('\n');
  const debut = lignes.findLastIndex((l) => l.startsWith('$ '));
  const bruit = /^\s*([ℹ✔﹣] ?|at |\[cause\]|errors: \[|[\]}],?$|Node\.js v)|^\s*$/;
  return lignes
    .slice(debut < 0 ? 0 : debut)
    .filter((l) => !bruit.test(l))
    .slice(-limite);
}

/** Le bilan affiché à la fin. Le code de sortie fait foi, jamais le texte. */
export function bilan(texte, code, fichier, duree = '') {
  const avis = uniques(texte.split('\n').filter((l) => AVIS.test(l)));
  if (code === 0) {
    const unitaires = Number(texte.match(/^\s*Tests\s.*?(\d+) passed/m)?.[1] ?? 0);
    const ignores = somme(texte, 'skipped');
    const compte = [
      unitaires && `${nombre(unitaires)} tests unitaires`,
      somme(texte, 'pass') && `${nombre(somme(texte, 'pass'))} scénarios`,
      ignores && `${nombre(ignores)} ignorés`,
    ].filter(Boolean);
    return [
      `✓ Suite réussie${duree && ` en ${duree}`}${compte.length ? ` : ${compte.join(', ')}` : ''}.`,
      ...avis,
      `Journal : ${fichier}`,
    ].join('\n');
  }
  const rates = echecs(texte);
  const detail = rates.length ? rates.map((nom) => `  ✖ ${nom}`) : finUtile(texte).map((l) => `  ${l}`);
  return [
    `✕ Suite en échec, code ${code}${rates.length ? `. ${rates.length > 1 ? `${rates.length} tests` : 'Un test'} en cause` : ''} :`,
    ...detail,
    ...avis,
    `Journal : ${fichier}`,
  ].join('\n');
}

/** Ouvre le journal et montre ses étapes au fil de l’eau. `descripteur` se donne tel quel aux processus lancés. */
export function ouvrirJournal(dossier, { dire = console.log, date = new Date(), rythme = 500 } = {}) {
  mkdirSync(dossier, { recursive: true });
  const fichier = `${dossier}/${date.toISOString().slice(0, 19).replaceAll(':', '-')}-${process.pid}.log`;
  const descripteur = openSync(fichier, 'a');
  const lecture = openSync(fichier, 'r');
  const decodeur = new StringDecoder('utf8');
  const bloc = Buffer.alloc(65_536);
  const debut = Date.now();
  let texte = '';
  let vu = 0;
  const lire = (fin) => {
    for (let n = readSync(lecture, bloc); n; n = readSync(lecture, bloc)) texte += decodeur.write(bloc.subarray(0, n));
    const limite = fin ? texte.length : texte.lastIndexOf('\n') + 1;
    for (const ligne of texte.slice(vu, limite).split('\n')) if (aMontrer(ligne)) dire(ligne);
    vu = limite;
  };
  dire(`Journal : ${fichier}`);
  const minuterie = setInterval(lire, rythme);
  return {
    fichier,
    descripteur,
    fermer(code) {
      clearInterval(minuterie);
      lire(true);
      closeSync(lecture);
      closeSync(descripteur);
      const secondes = Math.round((Date.now() - debut) / 1000);
      dire(bilan(texte, code, fichier, `${Math.floor(secondes / 60)} min ${String(secondes % 60).padStart(2, '0')} s`));
    },
  };
}
