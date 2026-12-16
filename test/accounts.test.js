import { expect, test } from 'vitest';
import { accountsSummary } from '../src/lib/accounts';

// Le pied de la barre latérale ne montre plus qu'un mot pour tous les comptes. S'il disait « prêts » alors qu'un
// service est déconnecté, le créateur lancerait une production qui échoue sans avoir vu l'alerte.
test('un seul compte à vérifier l’emporte sur les comptes prêts et sur une vérification en cours', () => {
  expect(accountsSummary(['ok', 'ok', 'bad'])).toEqual({ tone: 'bad', label: '1 à vérifier' });
  expect(accountsSummary(['bad', 'checking', 'bad'])).toEqual({ tone: 'bad', label: '2 à vérifier' });
});

test('« Comptes prêts » exige que chaque compte utilisé soit prêt', () => {
  expect(accountsSummary(['ok', 'ok'])).toEqual({ tone: 'ok', label: 'Comptes prêts' });
  // Un compte jamais vérifié n'est pas prêt : le dire rassurerait à tort avant le premier lancement.
  expect(accountsSummary(['ok', 'unknown']).tone).toBe('unknown');
  expect(accountsSummary([]).tone).toBe('unknown');
  expect(accountsSummary(['ok', 'checking'])).toEqual({ tone: 'checking', label: 'Vérification…' });
});
