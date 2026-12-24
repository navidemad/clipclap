import { afterEach, expect, test, vi } from 'vitest';
import { verifierCLI, verifierCompte } from '../scripts/acp/gardes.mjs';
import { verifierGrok } from '../scripts/acp/grok.mjs';
import { acp } from '../src/lib/acp';
import { codeDe, codeTache } from '../src/lib/erreurs';
import { remedies } from '../src/lib/refs';

afterEach(() => vi.restoreAllMocks());
const echec = async (promesse) =>
  promesse.then(
    () => undefined,
    (e) => e,
  );
const code = (f) => {
  try {
    f();
  } catch (e) {
    return e.code;
  }
};
function repondre(...messages) {
  vi.spyOn(window.studio.liaison, 'demander').mockImplementation((_q, rappel) => {
    queueMicrotask(() => {
      for (const message of messages) rappel({ message });
    });
    return () => {};
  });
}

// Le bouton dépendait des mots de la phrase : une majuscule à « Clé » suffisait à proposer « Réessayer » au lieu de la clé.
test('reformuler une erreur ne change jamais le bouton proposé : seul le code compte', () => {
  for (const err of ['Clé Higgsfield illisible sur cet ordinateur.', 'Le trousseau a changé.', ''])
    expect(remedies(codeTache({ err, code: 'cle' }), 'Happy Wan')[0]).toMatchObject({ action: 'help', target: 'tHiggsfield' });
  // Une phrase qui parle de compte ou de quota ne détourne plus une simple panne.
  expect(remedies(codeTache({ err: 'Compte déconnecté, quota épuisé', code: 'panne' }), 'Codex').map((r) => r.action)).toEqual(['retry']);
});

test('chaque garde de la liaison donne la cause qu’elle a constatée', () => {
  const auth = { state: 'authenticated', accounts: [{ active: true, label: 'ChatGPT Plus' }] };
  const plan = { poolId: 'codex', state: 'available', meters: [{ usedPercent: 12 }] };
  const credits = { poolId: 'credits', state: 'exhausted', meters: [{ meterId: 'balance', remaining: 0 }] };
  expect(code(() => verifierCLI('codex', 'Not logged in'))).toBe('connexion');
  expect(code(() => verifierCompte('codex', { ...auth, accounts: [] }, { pools: [plan, credits] }))).toBe('connexion');
  expect(code(() => verifierCompte('codex', auth, { pools: [plan] }))).toBe('frais');
  expect(code(() => verifierCompte('codex', auth, { pools: [{ ...plan, meters: [{ usedPercent: 100 }] }, credits] }))).toBe('quota');
  expect(code(() => verifierGrok({}, undefined, {}))).toBe('connexion');
});

test('le code de la liaison arrive à la page. Sans lui, ou inconnu, l’outil local est en cause', async () => {
  for (const [message, attendu] of [
    [{ error: 'codex • quota inclus indisponible', code: 'quota' }, 'quota'],
    [{ error: 'Une phrase jamais vue', code: 'connexion' }, 'connexion'],
    [{ error: 'Échec de la liaison ACP' }, 'liaison'],
    [{ error: 'Compte déconnecté', code: 'constructor' }, 'liaison'],
  ]) {
    repondre(message);
    expect(codeDe(await echec(acp('codex', { text: 'plan', images: [] }))), message.error).toBe(attendu);
  }
});

// Une demande partie est peut-être presque prête : le geste utile est d’attendre plus longtemps, pas de revoir son compte.
test('un silence après l’envoi dépasse le délai, un silence avant l’envoi met la liaison en cause', async () => {
  repondre({ started: true });
  expect(codeDe(await echec(acp('codex', { text: 'plan', images: [] }, { timeout: 20 })))).toBe('delai');
  repondre();
  expect(codeDe(await echec(acp('codex', { text: 'plan', images: [] }, { timeout: 20 })))).toBe('liaison');
});

test('un film enregistré avant les codes garde des boutons utiles, et un code inconnu restauré ne casse pas l’écran', () => {
  const SUITE = '. Vérifie le compte et son quota dans';
  for (const [err, attendu] of [
    ['Compte Codex déconnecté', 'connexion'],
    ['Connexion requise • Codex. Vérifie le compte et son quota dans Comptes.', 'connexion'],
    ['Quota épuisé', 'quota'],
    ['Vidéo non reçue après 15 min.', 'delai'],
    ['Interrompue. Récupère le résultat avant de redemander une image.', 'panne'],
    // Le conseil ajouté par la liaison ne doit pas passer pour la cause, quel que soit l’ancien nom de la page.
    [`Page introuvable • Codex${SUITE} Dépannage.`, 'panne'],
    [`Page introuvable • Codex${SUITE} Réglages → Comptes.`, 'panne'],
    [`Page introuvable • Codex${SUITE} Comptes.`, 'panne'],
    ['Clé Higgsfield illisible sur cet ordinateur. Colle-la de nouveau dans Comptes.', 'cle'],
  ]) {
    expect(codeTache({ err }), err).toBe(attendu);
    expect(codeTache({ err, code: 'constructor' }), err).toBe(attendu);
  }
});
