// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { copyElectronNotices } from '../scripts/release/qualifier.mjs';

test('les licences suivent le binaire testé même si le processus a déjà résolu Electron avant l’installation', ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-licences-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const desktop = join(dir, 'desktop');
  const link = join(desktop, 'node_modules/electron');
  mkdirSync(join(desktop, 'node_modules'), { recursive: true });
  for (const name of ['cache', 'installation']) {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, 'package.json'), '{}');
  }
  symlinkSync(join(dir, 'cache'), link, 'junction');
  createRequire(join(desktop, 'package.json')).resolve('electron/package.json');
  unlinkSync(link);
  symlinkSync(join(dir, 'installation'), link, 'junction');
  mkdirSync(join(link, 'dist'));
  writeFileSync(join(link, 'dist/LICENSE'), 'Electron');
  writeFileSync(join(link, 'dist/LICENSES.chromium.html'), 'Chromium');

  copyElectronNotices(dir, dir);
  expect(readFileSync(join(dir, 'Electron.txt'), 'utf8')).toBe('Electron');
  expect(readFileSync(join(dir, 'LICENSES.chromium.txt'), 'utf8')).toBe('Chromium');
});
