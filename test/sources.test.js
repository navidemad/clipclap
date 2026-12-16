/* Une seule source par texte envoyé aux IA : une copie qui dérive fait modifier le mauvais fichier sans effet. */

import { execSync } from 'node:child_process';
import { expect, test } from 'vitest';
import { read } from './load.js';

const tracked = execSync('git ls-files', { cwd: process.cwd() }).toString().trim().split('\n');

test("le metaprompt envoyé par l'extension n'existe qu'en un exemplaire", () => {
  const first = read('src/public/metaprompt.txt').split('\n')[0];
  const copies = tracked.filter((f) => /\.(txt|md)$/.test(f) && read(f).split('\n')[0] === first);
  expect(copies).toEqual(['src/public/metaprompt.txt']);
});

test("les consignes de Grok Imagine ne sont recopiées dans aucun script de l'extension", () => {
  // L'extension les lit dans prompt-imagine.txt : une copie en dur reviendrait à deux versions
  const lines = read('src/public/prompt-imagine.txt')
    .split('\n')
    .filter((l) => l.length > 40);
  const scripts = tracked
    .filter((f) => /^src\/(entrypoints|lib)\/.+\.(js|ts|svelte)$/.test(f))
    .map(read)
    .join('\n');
  expect(lines.filter((l) => scripts.includes(l))).toEqual([]);
});
