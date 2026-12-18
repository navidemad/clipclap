// @vitest-environment node
// Installation par le Terminal : l'app arrive dans Applications sans glisser ni confirmer la sécurité,
// et un paquet abîmé ou falsifié ne remplace jamais l'app déjà installée.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const mac = process.platform === 'darwin' && process.arch === 'arm64';
const script = join(import.meta.dirname, '..', 'scripts', 'installer', 'mac.sh');

function bundle(dossier, version) {
  const app = join(dossier, 'ClipClap.app');
  mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
  writeFileSync(
    join(app, 'Contents', 'Info.plist'),
    `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>ClipClap</string><key>CFBundleIdentifier</key><string>fr.clipclap.essai</string>
<key>CFBundleShortVersionString</key><string>${version}</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>`,
  );
  writeFileSync(join(app, 'Contents', 'MacOS', 'ClipClap'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '-s', '-', app], { stdio: 'ignore' });
  return app;
}
const version = (app) =>
  execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', join(app, 'Contents', 'Info.plist')])
    .toString()
    .trim();

describe.skipIf(!mac)('installation de ClipClap par le Terminal sur Mac', () => {
  let travail;
  let serveur;
  let depot;
  let zip;
  let sha256;
  const routes = new Map();
  beforeAll(async () => {
    travail = realpathSync(mkdtempSync(join(tmpdir(), 'clipclap-installer-')));
    const source = join(travail, 'source');
    mkdirSync(source);
    const app = bundle(source, '0.13.0');
    zip = readFileSync(
      (() => {
        const chemin = join(travail, 'ClipClap-0.13.0-mac-arm64.zip');
        execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', app, chemin]);
        return chemin;
      })(),
    );
    sha256 = createHash('sha256').update(zip).digest('hex');
    routes.set('/releases/download/coquille-v0.13.0/ClipClap-0.13.0-mac-arm64.zip', zip);
    serveur = createServer((req, res) => {
      const corps = routes.get(req.url);
      res.writeHead(corps ? 200 : 404, { 'content-type': 'application/octet-stream' }).end(corps ?? 'absent');
    });
    await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
    depot = `http://127.0.0.1:${serveur.address().port}`;
  });
  afterAll(() => {
    serveur?.close();
    if (travail) rmSync(travail, { recursive: true, force: true });
  });

  function canal(empreinte) {
    const corps = {
      format: 1,
      canal: 'coquille',
      version: '0.13.0',
      publie: new Date().toISOString(),
      fichiers: { 'darwin-arm64': { nom: 'ClipClap-0.13.0-mac-arm64.zip', taille: zip.length, sha256: empreinte } },
    };
    routes.set(
      '/releases/download/canal-coquille/coquille.json',
      JSON.stringify({ cle: 'essai', signature: 'x', corps: JSON.stringify(corps) }),
    );
  }
  function installer(applications) {
    return new Promise((ok) => {
      // BASH_ENV vide : un fichier de démarrage du shell de la machine ne doit pas changer le résultat.
      const p = spawn('bash', [script], {
        env: { ...process.env, BASH_ENV: '', CLIPCLAP_DEPOT: depot, CLIPCLAP_APPLICATIONS: applications, CLIPCLAP_OUVRIR: '0' },
      });
      let sortie = '';
      p.stdout.on('data', (d) => (sortie += d));
      p.stderr.on('data', (d) => (sortie += d));
      p.on('close', (code) => ok({ code, sortie }));
    });
  }

  test('remplace l’ancienne version par celle du canal, sans marque de quarantaine', async () => {
    const applications = join(travail, 'Applications-maj');
    mkdirSync(applications);
    bundle(applications, '0.12.0');
    canal(sha256);
    const { code, sortie } = await installer(applications);
    expect(sortie).toContain('ClipClap 0.13.0 est installé');
    expect(code).toBe(0);
    const app = join(applications, 'ClipClap.app');
    expect(version(app)).toBe('0.13.0');
    // Sans cet attribut, macOS ouvre l'app sans demander de confirmation.
    expect(execFileSync('/usr/bin/xattr', ['-r', app]).toString()).not.toContain('com.apple.quarantine');
    expect(execFileSync('/bin/ls', [applications]).toString().trim()).toBe('ClipClap.app');
  });

  test('un paquet dont l’empreinte diffère du canal laisse l’app installée intacte', async () => {
    const applications = join(travail, 'Applications-falsifie');
    mkdirSync(applications);
    bundle(applications, '0.12.0');
    canal('0'.repeat(64));
    const { code, sortie } = await installer(applications);
    expect(code).toBe(1);
    expect(sortie).toContain('Empreinte différente de celle du canal');
    expect(version(join(applications, 'ClipClap.app'))).toBe('0.12.0');
  });
});
