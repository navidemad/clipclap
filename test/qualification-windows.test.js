// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { qualify } from '../scripts/release/qualifier.mjs';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));
vi.mock('../desktop/src/outils-recette.ts', () => ({ empreinteOutils: () => 'lot-test' }));
vi.mock('node:fs', () => ({
  copyFileSync: vi.fn(),
  mkdirSync: vi.fn(),
  rmSync: vi.fn(),
  readFileSync: (file) => {
    if (file.endsWith('outils.json')) return JSON.stringify({ empreinte: 'lot-test', cible: 'win32-x64' });
    if (file.endsWith('package.json')) return JSON.stringify({ devDependencies: { electron: '46' } });
    return Buffer.from('avis');
  },
}));

beforeEach(() => {
  execFileSync.mockImplementation((bin, args) => {
    if (bin === 'node' && args[0] === '-p') return join('projet', 'node_modules', 'electron', 'package.json');
  });
  vi.stubGlobal('process', { ...process, platform: 'win32', arch: 'x64', env: { SystemRoot: 'Windows' } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function commands(mode) {
  execFileSync.mockClear();
  copyFileSync.mockClear();
  qualify('projet', 'lot', '1.2.3', mode);
  // Chaque poste doit installer le workspace une seule fois, à partir du verrou commun.
  const installs = execFileSync.mock.calls.filter(([bin, args]) => bin === 'bun' && args[0] === 'install');
  expect(installs.map(([, args, { cwd }]) => [cwd, ...args])).toEqual([['projet', 'install', '--frozen-lockfile']]);
  return execFileSync.mock.calls.map(([bin, args]) => [bin, ...args].join(' '));
}

test('la publication exécute tous les contrôles avec la compression du manifeste', () => {
  const full = commands();
  expect(full).toContain('bun run test:electron');
  expect(full).toContain('bun essai/mise-a-jour.ts');
  expect(full).toContain('bun run electron-builder --win nsis --x64 --publish never');
  expect(full.at(-1)).toContain('le vrai hôte');
  const measures = commands('--mesures');
  expect(measures).toContain('pwsh -File desktop/essai/whisper.ps1');
  expect(measures).toEqual(expect.arrayContaining(full));
});

test('les deux postes de développement couvrent ensemble la qualification sans attendre le lot pour tester Electron', () => {
  const full = commands();
  const electron = commands('--electron');
  expect(electron).toContain('bun run test:electron');
  expect(electron).toContain('bun run check');
  expect(electron.join(' ')).not.toMatch(/outils|mise-a-jour|electron-builder/);
  const install = commands('--installation');
  expect(install).toContain('bun essai/mise-a-jour.ts');
  // Une compilation locale réussie ne garantit pas que l’installateur livre la liaison.
  expect(install).toContain(
    `bun test/electron/verifier-aot.mjs ${join('projet', 'desktop', 'paquets', 'win-unpacked/resources/liaison/liaison.exe')}`,
  );
  expect(install).not.toContain('bun run test:electron');
  expect(install.find((cmd) => cmd.includes('electron-builder'))).toContain('-c.compression=store');
  expect(copyFileSync).toHaveBeenCalledWith(
    join('projet', 'desktop', 'paquets', 'ClipClap-1.2.3-windows-x64.exe'),
    join('lot', 'ClipClap-1.2.3-windows-x64.exe'),
  );
  const controls = (list) => list.filter((cmd) => !['bun run build', 'bun install --frozen-lockfile'].includes(cmd)).sort();
  expect(controls([...electron, ...install].map((cmd) => cmd.replace(' -c.compression=store', '')))).toEqual(controls(full));
});

test('une option erronée ne doit jamais faire passer une qualification partielle pour une release', () => {
  expect(() => commands('--instal')).toThrow('Mode de qualification');
  expect(execFileSync).not.toHaveBeenCalled();
});
