import { expect, test } from 'vitest';
import { lireChaines } from '../src/lib/chaines';
import { preferences } from '../src/lib/studioArchive';

test('réimporter un fichier Windows ne duplique pas les chaînes et garde les groupes de langues', () => {
  const liste = lireChaines('\ufeffpt @B.test\r\nfr @demo_1\r\nPT b.test\nES hola\nEN test');
  expect(liste.total).toBe(4);
  expect(liste.texte).toBe('FR @demo_1\nES @hola\nPT @b.test\nEN @test');
  expect(lireChaines(liste.texte)).toEqual(liste);
  expect(() => lireChaines('FR abc\nES ABC')).toThrow('Ligne 2');
});

test('un fichier ne peut pas faire ouvrir un site arbitraire ou injecter une destination', () => {
  for (const nom of ['https://exemple.net', 'a/video/1', 'a?test', 'a@exemple.net', '<script>', 'a..b', 'test.']) {
    expect(() => lireChaines('FR @' + nom)).toThrow();
  }
  expect(() => lireChaines('DE @inconnu')).toThrow();
});

test('partager une sauvegarde de films ne divulgue pas les chaînes du profil', () => {
  expect(preferences).not.toContain('chaines');
});
