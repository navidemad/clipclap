// Exercer le binaire du paquet, y compris le second processus ACP, sans compte ni Node dans le PATH.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Decodeur, ORIGINE_HOTE, trame } from '../../desktop/src/liaison.ts';

const win = process.platform === 'win32';
const profil = mkdtempSync(join(tmpdir(), 'studio-aot-'));
const cwd = join(profil, 'configuration');
const double = join(profil, win ? 'simulation.exe' : 'simulation');
const env = {
  HOME: profil,
  USERPROFILE: profil,
  TMPDIR: profil,
  TEMP: profil,
  TMP: profil,
  APPDATA: profil,
  LOCALAPPDATA: profil,
  PATH: win ? join(process.env.SystemRoot, 'System32') : '/usr/bin:/bin',
  SystemRoot: process.env.SystemRoot,
};

async function demander(message) {
  const proc = spawn(process.argv[2], [ORIGINE_HOTE], { cwd, env, timeout: 30000, stdio: ['pipe', 'pipe', 'ignore'] });
  const fin = once(proc, 'close');
  const decodeur = new Decodeur();
  const recus = [];
  proc.stdin.write(trame(message));
  try {
    for await (const bloc of proc.stdout) {
      recus.push(...decodeur.pousser(bloc));
      if (recus.at(-1)?.done || recus.at(-1)?.error) proc.stdin.end();
    }
    assert.equal((await fin)[0], 0);
    assert.ok(!decodeur.incomplet);
    return recus;
  } finally {
    proc.kill();
  }
}

try {
  mkdirSync(cwd);
  // Même une erreur du binaire ne doit pas laisser une URL signée dans le journal.
  const refus = spawnSync(process.argv[2], ['--radar'], {
    cwd,
    env,
    input: 'https://example.invalid/?signature=secret',
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.equal(refus.status, 1);
  assert.equal(refus.stdout + refus.stderr, '');
  execFileSync('bun', ['compile', 'test/electron/codex-simule.mjs', '--outfile', double]);
  writeFileSync(join(cwd, 'installation.json'), JSON.stringify({ origin: ORIGINE_HOTE, path: env.PATH, codex: double, claude: double }));
  const id = '00000000-0000-0000-0000-000000000000';
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  mkdirSync(join(profil, 'recuperation'));
  writeFileSync(join(profil, 'recuperation', `${id}.png`), Buffer.from(png, 'base64'));
  assert.deepEqual(await demander({ agent: 'codex', collect: id }), [{ part: png }, { done: true, cut: false }]);
  assert.deepEqual(await demander({ agent: 'codex', check: true }), [{ error: 'Échec de la liaison ACP', code: 'liaison' }]);
  const appels = readFileSync(join(profil, 'initialisations'), 'utf8').split(' ');
  assert.ok(appels.includes('initialize') && appels.includes('account/read') && !appels.includes('turn/start'));
  assert.deepEqual(await demander({ agent: 'claude', check: true }), [{ error: 'Échec de la liaison ACP', code: 'liaison' }]);
  const lancements = readFileSync(join(profil, 'claude'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(lancements.length, 1);
  // Dernier Opus, aucun outil, aucun réglage ni serveur MCP du poste.
  for (const option of ['--model=opus', '--tools=', '--setting-sources=', '--strict-mcp-config', '--no-session-persistence'])
    assert.ok(lancements[0].includes(option), `${option} absent`);
  console.log('Liaison AOT du paquet vérifiée, cache et contrôle du compte sans Node.');
} finally {
  rmSync(profil, { recursive: true, force: true });
}
