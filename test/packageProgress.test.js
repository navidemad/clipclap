import { expect, test } from 'vitest';
import { packageRetry, packageStep } from '../src/lib/packageProgress';
import { fixture, parse } from './load';

test('le premier message donne le total avant même de recevoir la suite', () => {
  const beginning = fixture('coupe-partie1');
  expect(packageStep(beginning.split('## SCÈNE')[0], 0)).toBe('Fiches des personnages');
  expect(packageStep(beginning, 0)).toBe('Scène 2 sur 3 · Écriture des consignes pour l’image');
});

test('un exemple dans un prompt ou un titre encore en cours ne fait pas sauter de scène', () => {
  const text = '## SCÈNE 2 — La gare — 6 secondes\n~~~\n## SCÈNE 8 — Exemple\n~~~\n## SCÈNE 1';
  expect(packageStep(text, 0)).toBe('Scène 2');
  expect(packageStep(`${text}0 — Le train — 6 secondes\n`, 10)).toBe('Scène 10 sur 10');
});

test('la relance distingue une scène absente de la fin manquante même si les prompts reçus sont complets', () => {
  const md = fixture('conforme').split('## 🖼️ MINIATURE')[0];
  const retry = (text) => packageRetry(parse.parsePackage(parse.mdToHtml(text)), 2, false, false).retry;
  expect(retry(md)).toContain('fin du scénario');
  expect(retry(md.replace('SCÈNE 3', 'SCÈNE 4'))).toContain('la scène 3');
  expect(retry(md.replace('Scènes : 3', 'Scènes : 4'))).toContain('restait des scènes');
  expect(retry('')).toContain('aucune scène');
});
