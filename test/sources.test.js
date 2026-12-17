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

test('le Studio peut démarrer sans l’ancien fichier de consignes vidéo', () => {
  expect(tracked).not.toContain('src/public/prompt-imagine.txt');
  expect(read('src/lib/settings.svelte.ts')).not.toContain('/prompt-imagine.txt');
});
