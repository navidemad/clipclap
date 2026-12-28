import { expect, test } from 'vitest';
import { characterStyle, rangerStyles, styles } from '../src/lib/characterStyles';

const plat = (...args) => rangerStyles(...args).flatMap((s) => s.styles);
const ids = (liste) => liste.map((style) => style.id);

test('la bibliothèque s’ouvre sur toutes les familles, puis les range sans doubler ni perdre un style', () => {
  const [populaires, ...familles] = rangerStyles('');
  expect(new Set(populaires.styles.map((style) => style.group)).size).toBe(6);
  for (const { nom, styles } of familles) expect(new Set(styles.map((style) => style.group)).size, nom).toBe(1);
  expect(ids(plat('')).sort()).toEqual(ids(styles).sort());
});

// Le créateur cherche d’abord ce qui ressemble à sa source : la famille du conseil passe devant, le style conseillé en tête.
test('un conseil fait passer sa famille devant, sans rien cacher', () => {
  const [proches, ...autres] = rangerStyles('', '', 'robots');
  expect(proches.nom).toBe('Proches de ton histoire');
  expect(proches.styles[0].id).toBe('robots');
  expect(new Set(proches.styles.map((style) => style.group))).toEqual(new Set([characterStyle('robots').group]));
  expect(autres.some((s) => s.nom === 'Objets')).toBe(false);
  expect(ids(plat('', '', 'robots')).sort()).toEqual(ids(styles).sort());
});

test('la recherche sans accent reste limitée à la famille choisie, même pour les variantes', () => {
  expect(plat('bubble tea')).toHaveLength(2);
  expect(ids(plat('bubble tea', 'Portraits Drama'))).toEqual(['drama-bubbletea']);
  expect(ids(plat('recuperation', 'Objets et machines'))).toEqual(['robots']);
  expect(rangerStyles('introuvable')).toEqual([]);
});

test('les noms distinguent les variantes sans dépendre de la casse ni du pluriel', () => {
  const labels = styles.map((s) => s.label.toLowerCase().replace(/s\b/g, ''));
  expect(new Set(labels).size).toBe(styles.length);
});
