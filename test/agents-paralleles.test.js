// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { surPortLibre } from '../scripts/preview/port.ts';

const occupe = (...ports) =>
  vi.fn((port) => {
    if (ports.includes(port)) throw Object.assign(new Error('occupé'), { code: 'EADDRINUSE' });
    return port;
  });

// Plusieurs agents vérifient leur écran en même temps, chacun depuis son worktree.
test('un deuxième aperçu prend le port suivant au lieu d’échouer', () => {
  expect(surPortLibre(occupe())).toBe(4173);
  expect(surPortLibre(occupe(4173, 4174))).toBe(4175);
});

test('un PORT demandé et occupé échoue : sinon l’agent capture l’interface d’un autre', () => {
  const ouvrir = occupe(4180);
  expect(() => surPortLibre(ouvrir, '4180')).toThrow('occupé');
  expect(ouvrir).toHaveBeenCalledTimes(1);
});

test('une autre erreur du serveur n’est pas prise pour un port occupé', () => {
  const ouvrir = vi.fn(() => {
    throw new Error('refusé');
  });
  expect(() => surPortLibre(ouvrir)).toThrow('refusé');
  expect(ouvrir).toHaveBeenCalledTimes(1);
});

// Sans cet en-tête, Claude Code lance l'agent dans le dossier commun et les lots s'écrasent sans erreur.
test('l’agent qui réalise un lot reçoit toujours son propre worktree', () => {
  const [, entete] = readFileSync('.agents/agents/studio-lot.md', 'utf8').split(/^---\r?$/m);
  expect(entete).toMatch(/^isolation: worktree\r?$/m);
});
