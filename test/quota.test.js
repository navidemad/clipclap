// @vitest-environment node
import { expect, test } from 'vitest';
import { releve, verifierCompte } from '../scripts/acp/gardes.mjs';
import { quotaGrok, verifierGrok } from '../scripts/acp/grok.mjs';
import { lireQuota, periode, resteEcrit } from '../src/lib/quota';

const heure = 3600000;
const dans = (h) => new Date(Date.now() + h * heure).toISOString();

test('le relevé ne transmet que des chiffres et des dates : la page n’a pas à connaître le compte', () => {
  const meters = [{ meterId: 'five_hour', label: 'privé', usedPercent: 1.8, window: 'PT5H', resetsAt: '2026-12-27T23:40:00.000Z' }];
  expect(releve(meters)).toEqual([{ utilise: 1.8, heures: 5, fin: '2026-12-27T23:40:00.000Z' }]);
  expect(releve([{ usedPercent: 5, window: 'P7D' }])[0].heures).toBe(168);
  // Une durée inconnue ne doit pas devenir une limite de zéro heure.
  expect(releve([{ usedPercent: 5, window: 'P1M' }])[0].heures).toBeUndefined();
  const auth = { state: 'authenticated', accounts: [{ active: true, label: 'ChatGPT Pro' }] };
  const credits = { poolId: 'credits', state: 'exhausted', meters: [{ meterId: 'balance', remaining: 0 }] };
  expect(verifierCompte('codex', auth, { pools: [{ poolId: 'codex', state: 'available', meters }, credits] }).quota).toEqual(
    releve(meters),
  );
});

test('une semaine Grok toute neuve est un quota plein, pas une limite atteinte', () => {
  const auth = { methodId: 'cached_token', codingDataRetentionOptOut: false };
  const compte = (config) => ({
    subscription_tier: 'SuperGrok',
    config: { onDemandCap: { val: 0 }, prepaidBalance: { val: 0 }, ...config },
  });
  const neuve = compte({ currentPeriod: { start: dans(-24), end: dans(144) } });
  expect(() => verifierGrok(auth, neuve, {})).not.toThrow();
  expect(quotaGrok(neuve)).toEqual([{ utilise: 0, heures: 168, fin: neuve.config.currentPeriod.end }]);
  // Hors d’une période en cours, l’absence de pourcentage ne dit rien : ne pas envoyer.
  for (const config of [{}, { currentPeriod: { start: dans(-200), end: dans(-32) } }, { currentPeriod: { start: dans(-24) } }])
    expect(() => verifierGrok(auth, compte(config), {})).toThrow(/Quota inclus indisponible/);
  // Un quota neuf n’excuse pas un dépassement payant possible.
  const payant = compte({ currentPeriod: neuve.config.currentPeriod, onDemandCap: { val: 10 } });
  expect(() => verifierGrok(auth, payant, {})).toThrow(/Dépassement payant/);
});

test('une mesure illisible disparaît au lieu d’annoncer un quota plein ou vide', () => {
  expect(lireQuota(undefined)).toBeUndefined();
  expect(lireQuota([{ utilise: null }, { utilise: 140 }, null])).toBeUndefined();
  expect(lireQuota([{ utilise: 40, heures: 168, fin: '2026-12-29T10:00:00.000Z' }, { utilise: 'x' }])).toEqual([
    { reste: 60, heures: 168, fin: Date.UTC(2026, 11, 29, 10) },
  ]);
  expect(lireQuota([{ utilise: 40, fin: 'demain' }])).toEqual([{ reste: 60 }]);
});

test('le reste s’arrondit vers le bas : en promettre plus ferait lancer une génération de trop', () => {
  expect(resteEcrit({ reste: 43.9 })).toBe('Il reste 43 %');
  expect(resteEcrit({ reste: 0.4 })).toBe('Il reste moins de 1 %');
  expect([168, 5, 720, undefined].map(periode)).toEqual(['Semaine', '5 heures', '30 jours', 'Période en cours']);
});
