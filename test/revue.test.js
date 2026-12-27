// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { historique } from '../scripts/plaquette/historique.mjs';

test('les notes de la session se comparent aux archives importées sans prendre une passe invalide comme référence', ({
  onTestFinished,
}) => {
  const racine = mkdtempSync(join(tmpdir(), 'clipclap-revues-'));
  onTestFinished(() => rmSync(racine, { recursive: true, force: true }));
  function archive(id, donnees, sansAudit = false) {
    const dossier = join(racine, id);
    mkdirSync(dossier);
    writeFileSync(
      join(dossier, 'resultats.json'),
      JSON.stringify({ date: new Date().toISOString(), revision: 'abc1234', vues: 1, ...donnees }),
    );
    writeFileSync(join(dossier, 'critique.md'), 'P02');
    if (!sansAudit) writeFileSync(join(dossier, 'audit.md'), 'P02');
  }
  const passe = (note) => ({ note, captures: ['P02.png'] });
  archive('1', { origine: 'Import', critique: { note: 27 }, audit: { note: 16 } });
  archive('2', { critique: { note: 40, captures: [] }, audit: passe(18) });
  archive('3', { critique: passe(31), audit: passe(21) });
  archive('4', { critique: passe(32), audit: passe(19) }, true);
  archive('5', { critique: passe(30), audit: passe(0) });
  const tableau = historique(racine);
  expect(tableau).not.toContain('2/critique.md');
  expect(tableau).toContain('[18](2/audit.md) (+2)');
  expect(tableau).not.toContain('3/audit.md');
  expect(tableau).not.toContain('4/audit.md');
  expect(tableau).toContain('[30](5/critique.md) (+3)');
  expect(tableau).toContain('[0](5/audit.md) (-16)');
});
