import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { dernierRapport, historique, lancer } from '../scripts/plaquette/revue.mjs';

function projet(onTestFinished) {
  vi.useFakeTimers({ toFake: ['Date'] });
  onTestFinished(() => vi.useRealTimers());
  const racine = mkdtempSync(join(tmpdir(), 'clipclap-revues-'));
  onTestFinished(() => rmSync(racine, { recursive: true, force: true }));
  const source = join(racine, 'plaquette');
  mkdirSync(source);
  writeFileSync(join(source, 'manifest.json'), JSON.stringify({ revision: 'abc1234', modifie: true, vues: [{}, {}] }));
  for (const nom of ['Studio.html', 'REVUE.md', 'contexte.txt', 'detection.json']) writeFileSync(join(source, nom), 'original');
  return { racine, source };
}

function reponse(note) {
  return { note, rapport: 'Preuve P02-1180', modele: 'claude-fable-5-2', refus: 0, captures: ['P02-1180.png'] };
}

test('la synthèse de Fable prime sur les résultats intermédiaires sans masquer leurs refus', async () => {
  const resultat = await dernierRapport([
    '{"type":"result","result":"en attente","permission_denials":[{}]}',
    '{"type":"assistant","message":{"content":[{"id":"a","name":"Read","input":{"file_path":"/plaquette/P02-1180.png"}},{"id":"b","name":"Read","input":{"file_path":"/plaquette/P02-1440.png"}}]}}',
    '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"a"},{"type":"tool_result","tool_use_id":"b","is_error":true}]}}',
    '{"type":"result","structured_output":{"note":31,"rapport":"synthèse"}}',
    '{"type":"system"}',
  ]);
  expect(resultat.structured_output).toEqual({ note: 31, rapport: 'synthèse' });
  expect(resultat.captures).toEqual(['P02-1180.png']);
  expect(resultat.refus).toBe(1);
});

test('deux revues du même commit gardent leurs propres preuves et mesurent les écarts sans influencer Fable', async ({
  onTestFinished,
}) => {
  const { racine, source } = projet(onTestFinished);
  const premier = await lancer(racine, source, (mode) => reponse(mode === 'critique' ? 27 : 16));
  vi.advanceTimersByTime(1000);
  writeFileSync(join(source, 'Studio.html'), 'nouveau');
  const second = await lancer(racine, source, (mode, prompt) => {
    expect(prompt).toContain(`/impeccable ${mode} src/components/App.svelte`);
    expect(prompt).toContain('2 écrans à 1180 et 1440');
    expect(prompt).not.toContain('Preuve P02-1180');
    return reponse(mode === 'critique' ? 30 : 15);
  });
  expect(readFileSync(join(racine, premier, 'Studio.html'), 'utf8')).toBe('original');
  expect(readFileSync(join(racine, second, 'Studio.html'), 'utf8')).toBe('nouveau');
  const tableau = historique(racine);
  expect(tableau).toContain(`[30](${second}/critique.md) (+3)`);
  expect(tableau).toContain(`[15](${second}/audit.md) (-1)`);
});

test('une revue incomplète garde le rapport valide sans fausser le prochain écart', async ({ onTestFinished }) => {
  const { racine, source } = projet(onTestFinished);
  await lancer(racine, source, () => reponse(12));
  vi.advanceTimersByTime(1000);
  await expect(lancer(racine, source, (mode) => reponse(mode === 'critique' ? 30 : 21))).rejects.toThrow(/audit/);
  const partielle = readdirSync(racine).find((id) => id.startsWith('20') && !historique(racine).includes(`${id}/audit.md`));
  expect(readFileSync(join(racine, partielle, 'critique.md'), 'utf8')).toContain('Preuve P02-1180');
  vi.advanceTimersByTime(1000);
  const finale = await lancer(racine, source, () => reponse(0));
  expect(historique(racine)).toContain(`[0](${finale}/critique.md) (-12)`);
});

test('une critique sans lecture de capture reste consultable mais sa note est exclue et l’audit continue', async ({ onTestFinished }) => {
  const { racine, source } = projet(onTestFinished);
  await expect(lancer(racine, source, (mode) => (mode === 'critique' ? { ...reponse(40), captures: [] } : reponse(15)))).rejects.toThrow(
    /capture/,
  );
  const dossier = readdirSync(racine).find((id) => id.startsWith('20'));
  expect(readFileSync(join(racine, dossier, 'critique.md'), 'utf8')).toContain('Preuve P02-1180');
  expect(historique(racine)).not.toContain('[40]');
  expect(historique(racine)).toContain(`[15](${dossier}/audit.md)`);
});
