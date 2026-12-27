// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

test('la préparation de la revue préserve les skills de Claude et refuse une installation étrangère ou incomplète', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'studio-skills-'));
  const racine = join(cwd, '.agents', 'skills');
  const dossier = join(racine, 'impeccable');
  const installer = () =>
    execFileSync(process.execPath, [resolve('scripts/plaquette/impeccable.mjs')], { cwd, stdio: 'pipe', timeout: 5000 });
  try {
    mkdirSync(join(cwd, '.claude'));
    mkdirSync(dossier, { recursive: true });
    symlinkSync(racine, join(cwd, '.claude', 'skills'), 'junction');
    const skill = join(dossier, 'SKILL.md');
    writeFileSync(skill, 'version: 1.0.0');
    expect(installer).toThrow(/Version inattendue/);
    expect(readFileSync(skill, 'utf8')).toBe('version: 1.0.0');
    writeFileSync(skill, 'version: 4.13.16');
    expect(installer).toThrow(/critique.md/);
    mkdirSync(join(dossier, 'reference'));
    writeFileSync(join(dossier, 'reference', 'critique.md'), 'critique');
    expect(installer).toThrow(/audit.md/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
