// @vitest-environment node
// Liaison locale de l'app : les outils IA ne s'installent que signés et intacts, l'hôte reçoit et rend des trames
// exactes, et fermer un port arrête l'hôte avec ce qu'il a lancé (sinon un agent continuerait à consommer le quota).
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { estAgent, scriptConnexion } from '../desktop/src/comptes.ts';
import { signerIndex, verifierIndex } from '../desktop/src/index-signe.ts';
import { Decodeur, Liaisons, preparerLiaison, RUPTURES, trame } from '../desktop/src/liaison.ts';
import { lireManifeste, Outils, urlOutils } from '../desktop/src/outils.ts';
import { CIBLES, cheminsOutils, empreinteOutils, estCible } from '../desktop/src/outils-recette.ts';

const dossiers = [];
function dossier() {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'studio-liaison-')));
  dossiers.push(d);
  return d;
}
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});
const sha = (octets) => createHash('sha256').update(octets).digest('hex');
const vivant = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const attendre = async (condition, ms = 8000) => {
  const fin = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > fin) throw new Error('Délai dépassé');
    await new Promise((r) => setTimeout(r, 50));
  }
};

describe('trames', () => {
  test('plusieurs trames d’une seule lecture arrivent toutes, dans l’ordre', () => {
    const d = new Decodeur();
    expect(d.pousser(Buffer.concat([trame({ part: 'a' }), trame({ part: 'b' }), trame({ done: true })]))).toEqual([
      { part: 'a' },
      { part: 'b' },
      { done: true },
    ]);
    expect(d.incomplet).toBe(false);
  });

  test('un préfixe coupé ou un caractère accentué coupé attendent la suite au lieu de casser le JSON', () => {
    const octets = trame({ part: 'scène éclairée' });
    const coupe = octets.indexOf(Buffer.from('é')) + 1;
    const d = new Decodeur();
    expect(d.pousser(octets.subarray(0, 2))).toEqual([]);
    expect(d.pousser(octets.subarray(2, coupe))).toEqual([]);
    expect(d.incomplet).toBe(true);
    expect(d.pousser(octets.subarray(coupe))).toEqual([{ part: 'scène éclairée' }]);
    expect(d.incomplet).toBe(false);
  });

  test('une taille annoncée démesurée est refusée avant d’accumuler la mémoire', () => {
    const entete = Buffer.alloc(4);
    entete.writeUInt32LE(100);
    expect(() => new Decodeur(50).pousser(entete)).toThrow('Trame trop grande');
  });
});

describe('connexion des comptes', () => {
  test('la page ne choisit qu’un service connu, jamais un programme', () => {
    expect(['claude', 'codex', 'grok'].every(estAgent)).toBe(true);
    for (const autre of ['claude-write', 'bash', 'codex-text', '', undefined, { agent: 'codex' }]) expect(estAgent(autre)).toBe(false);
  });

  test('sous Mac, une apostrophe dans le chemin ne casse pas la commande du terminal', () => {
    const { fichier, contenu } = scriptConnexion('codex', "/Users/l'été/Studio local app/outils/codex", 'darwin');
    expect(fichier).toBe('connexion-codex.command');
    expect(contenu).toContain(`'/Users/l'\\''été/Studio local app/outils/codex' login`);
    const sortie = execFileSync('/bin/sh', [
      '-c',
      `printf '%s' ${contenu
        .split('\n')
        .find((l) => l.endsWith('login'))
        .replace(' login', '')}`,
    ]);
    expect(sortie.toString()).toBe("/Users/l'été/Studio local app/outils/codex");
  });

  test('Claude se connecte par sa propre commande, sans que le Studio voie l’identifiant', () => {
    expect(scriptConnexion('claude', '/outils/claude', 'darwin').contenu).toContain("'/outils/claude' auth login");
  });

  test('sous Windows, « % » dans le chemin reste littéral et un guillemet est refusé', () => {
    const { fichier, contenu } = scriptConnexion('codex', 'C:\\Users\\Léa%20\\AppData\\codex.exe', 'win32');
    expect(fichier).toBe('connexion-codex.cmd');
    expect(contenu).toContain('"C:\\Users\\Léa%%20\\AppData\\codex.exe" login');
    expect(contenu).toContain('\r\n');
    expect(() => scriptConnexion('grok', 'C:\\a"&calc.exe', 'win32')).toThrow('Chemin invalide');
  });
});

describe('outils', () => {
  test('ne plus assembler ni attendre un lot Intel lors de la publication des outils', () => {
    expect(CIBLES).toEqual(['darwin-arm64', 'win32-x64']);
    expect(estCible('darwin-x64')).toBe(false);
  });

  test('Claude Code embarqué connaît Opus 5.6, sinon « opus » écrirait avec un modèle plus ancien sans le dire', () => {
    const version = /claude-agent-sdk@0\.3\.(\d+)"/.exec(readFileSync('scripts/acp/bun.lock', 'utf8'))?.[1];
    // Opus 5.6 arrive avec Claude Code 2.1.354, livré par la version 0.3.354 du SDK.
    expect(Number(version)).toBeGreaterThanOrEqual(354);
  });

  test('le lot ACP ne doit plus installer un runtime Node sur aucune plateforme', () => {
    for (const file of ['package.json', 'bun.lock']) {
      expect(readFileSync(`scripts/acp/${file}`, 'utf8')).not.toMatch(/"node-(bin-|win-|linux-)/);
    }
  });

  test('les chemins des exécutables suivent les paquets npm de chaque plateforme', () => {
    expect(cheminsOutils('darwin-arm64')).toEqual({
      claude: 'node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude',
      codex: 'node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex',
      grok: 'grok',
      ffmpeg: 'video/ffmpeg',
      ffprobe: 'video/ffprobe',
    });
    expect(cheminsOutils('win32-x64')).toEqual({
      claude: 'node_modules/@anthropic-ai/claude-agent-sdk-win32-x64/claude.exe',
      codex: 'node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe',
      grok: 'grok.exe',
      ffmpeg: 'video/ffmpeg.exe',
      ffprobe: 'video/ffprobe.exe',
    });
  });

  test('un verrou modifié change l’empreinte : l’app ne réutilise pas des outils d’une autre version', () => {
    const d = dossier();
    writeFileSync(join(d, 'package.json'), '{}');
    writeFileSync(join(d, 'bun.lock'), 'a');
    const avant = empreinteOutils(d);
    expect(avant).toMatch(/^[0-9a-f]{16}$/);
    writeFileSync(join(d, 'bun.lock'), 'b');
    expect(empreinteOutils(d)).not.toBe(avant);
  });

  test('le canal des outils a une empreinte pour version, jamais un numéro', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const cles = { essai: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64') };
    const corps = (version) => ({ format: 1, canal: 'outils', version, publie: new Date().toISOString(), fichiers: {} });
    expect(verifierIndex(signerIndex(corps('0123456789abcdef'), privateKey, 'essai'), cles, 'outils').version).toBe('0123456789abcdef');
    expect(() => signerIndex(corps('1.0.0'), privateKey, 'essai')).toThrow('Version invalide');
    // Un index d'outils ne peut pas passer pour une coquille, ni l'inverse.
    expect(() => verifierIndex(signerIndex(corps('0123456789abcdef'), privateKey, 'essai'), cles, 'coquille')).toThrow('Canal inattendu');
  });

  function fauxOutils(d, { empreinte = '0123456789abcdef', cible = 'darwin-arm64', chemins } = {}) {
    const c = chemins ?? cheminsOutils(cible);
    for (const relatif of Object.values(c)) {
      if (relatif.includes('..') || relatif.startsWith('/')) continue;
      mkdirSync(join(d, relatif, '..'), { recursive: true });
      writeFileSync(join(d, relatif), '#!/bin/sh\n', { mode: 0o755 });
    }
    writeFileSync(join(d, 'outils.json'), JSON.stringify({ format: 1, empreinte, cible, chemins: c }));
    return d;
  }

  test('un manifeste qui sortirait du dossier ou viendrait d’une autre version est refusé', () => {
    const attendu = { empreinte: '0123456789abcdef', cible: 'darwin-arm64' };
    expect(lireManifeste(fauxOutils(dossier()), attendu).codex).toMatch(/bin\/codex$/);
    expect(() => lireManifeste(fauxOutils(dossier(), { empreinte: 'ffffffffffffffff' }), attendu)).toThrow('autre version');
    expect(() => lireManifeste(fauxOutils(dossier(), { cible: 'win32-x64' }), attendu)).toThrow('autre version');
    const sortant = { ...cheminsOutils('darwin-arm64'), grok: '../grok' };
    expect(() => lireManifeste(fauxOutils(dossier(), { chemins: sortant }), attendu)).toThrow('Chemin invalide pour grok');
    const absolu = { ...cheminsOutils('darwin-arm64'), codex: '/usr/bin/env' };
    expect(() => lireManifeste(fauxOutils(dossier(), { chemins: absolu }), attendu)).toThrow('Chemin invalide pour codex');
    // Un lien placé dans l'archive ne doit pas faire lancer un programme du système.
    const lien = fauxOutils(dossier());
    rmSync(join(lien, 'grok'));
    symlinkSync('/bin/sh', join(lien, 'grok'));
    expect(() => lireManifeste(lien, attendu)).toThrow('grok absent');
  });

  function serveurOutils({ empreinte, cible, archive, cle, alterer = false }) {
    const nom = `outils-${empreinte}-${cible}.tar.gz`;
    const index = signerIndex(
      {
        format: 1,
        canal: 'outils',
        version: empreinte,
        publie: new Date().toISOString(),
        fichiers: { [cible]: { nom, taille: archive.length, sha256: sha(archive) } },
      },
      cle,
      'essai',
    );
    const appels = [];
    const f = async (url) => {
      appels.push(url);
      if (url === urlOutils('https://depot', empreinte, 'outils.json')) return new Response(index);
      if (url === urlOutils('https://depot', empreinte, nom)) return new Response(alterer ? Buffer.from(archive).fill(1, 0, 10) : archive);
      return new Response('absent', { status: 404 });
    };
    return { f, appels };
  }

  test('les outils signés s’installent une fois, sans laisser l’archive ni les anciennes empreintes', async () => {
    const empreinte = '0123456789abcdef';
    const cible = `${process.platform}-${process.arch}`;
    const source = fauxOutils(dossier(), { empreinte, cible: CIBLES.includes(cible) ? cible : 'darwin-arm64' });
    // L'empreinte attendue vaut pour la plateforme de la machine qui lance le test.
    writeFileSync(join(source, 'outils.json'), JSON.stringify({ format: 1, empreinte, cible, chemins: cheminsOutils('darwin-arm64') }));
    const archive = join(dossier(), 'outils.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', source, '.']);
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const cles = { essai: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64') };
    const donnees = dossier();
    mkdirSync(join(donnees, 'outils', 'ancienne'), { recursive: true });
    const { f, appels } = serveurOutils({ empreinte, cible, archive: readFileSync(archive), cle: privateKey });
    const etats = [];
    const outils = new Outils({ depot: 'https://depot', cles, empreinte, cible, donnees, fetch: f, tar: 'tar' });
    outils.ecouter((e) => etats.push(e.etat));
    // Deux demandes simultanées (deux ports ouverts) : un seul téléchargement.
    const [a, b] = await Promise.all([outils.installer(), outils.installer()]);
    expect(a).toEqual(b);
    expect(appels.filter((u) => u.endsWith('.tar.gz'))).toHaveLength(1);
    expect(existsSync(a.codex)).toBe(true);
    expect(readdirSync(join(donnees, 'outils'))).toEqual([empreinte]);
    expect(existsSync(join(donnees, 'mises-a-jour', 'outils'))).toBe(false);
    expect(etats.at(0)).toBe('installation');
    expect(etats.at(-1)).toBe('prets');
    // Au lancement suivant, rien n'est retéléchargé.
    const ensuite = new Outils({ depot: 'https://depot', cles, empreinte, cible, donnees, fetch: f, tar: 'tar' });
    expect(await ensuite.installer()).toEqual(a);
    expect(appels.filter((u) => u.endsWith('.tar.gz'))).toHaveLength(1);
  });

  test('des outils déjà installés sont prêts dès le lancement, sans téléchargement', () => {
    const empreinte = '0123456789abcdef';
    const cible = 'darwin-arm64';
    const donnees = dossier();
    fauxOutils(join(donnees, 'outils', empreinte), { empreinte, cible });
    const f = () => {
      throw new Error('aucun téléchargement attendu');
    };
    const outils = new Outils({ depot: 'https://depot', cles: {}, empreinte, cible, donnees, fetch: f });
    expect(outils.etat.etat).toBe('absents');
    expect(outils.prets()?.grok).toBe(join(donnees, 'outils', empreinte, 'grok'));
    expect(outils.etat.etat).toBe('prets');
  });

  test('une archive altérée ne laisse aucun outil installé', async () => {
    const empreinte = '0123456789abcdef';
    const cible = `${process.platform}-${process.arch}`;
    const archive = join(dossier(), 'outils.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', fauxOutils(dossier(), { empreinte }), '.']);
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const cles = { essai: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64') };
    const donnees = dossier();
    const { f } = serveurOutils({ empreinte, cible, archive: readFileSync(archive), cle: privateKey, alterer: true });
    const outils = new Outils({ depot: 'https://depot', cles, empreinte, cible, donnees, fetch: f, tar: 'tar' });
    await expect(outils.installer()).rejects.toThrow('SHA-256');
    expect(outils.etat).toMatchObject({ etat: 'erreur' });
    expect(outils.prets()).toBeNull();
    expect(existsSync(join(donnees, 'outils', empreinte))).toBe(false);
  });
});

describe('hôte', () => {
  function preparer({ script, exe = process.execPath }) {
    const source = join(dossier(), 'hote.mjs');
    writeFileSync(source, script);
    const donnees = dossier();
    const chemins = { claude: '/c', codex: '/x', grok: '/g' };
    return { exe, args: [source], donnees, chemins };
  }

  test('seule la configuration reste dans le profil et les médias survivent à la mise à jour', () => {
    const r = { ...preparer({ script: '' }), cle: '0.1.0-abc' };
    mkdirSync(join(r.donnees, 'liaison', 'recuperation'), { recursive: true });
    mkdirSync(join(r.donnees, 'liaison', '0.0.9-abc'), { recursive: true });
    const d = preparerLiaison(r);
    expect(readdirSync(d).sort()).toEqual(['installation.json']);
    expect(JSON.parse(readFileSync(join(d, 'installation.json'), 'utf8'))).toMatchObject({ origin: 'studio://app/', codex: '/x' });
    // Les médias déjà payés survivent au changement de version ; l'ancienne copie disparaît.
    expect(readdirSync(join(r.donnees, 'liaison')).sort()).toEqual(['0.1.0-abc', 'recuperation']);
    writeFileSync(join(d, 'marque'), '');
    expect(preparerLiaison(r)).toBe(d);
    expect(existsSync(join(d, 'marque'))).toBe(true);
    expect(existsSync(join(preparerLiaison({ ...r, chemins: { ...r.chemins, codex: '/autre' } }), 'marque'))).toBe(false);
  });

  test('chaque message de l’hôte arrive dans l’ordre, puis la fin avec le message de Chrome', async () => {
    const script = `
      import { once } from 'node:events';
      const t = (m) => { const c = Buffer.from(JSON.stringify(m)); const n = Buffer.alloc(4); n.writeUInt32LE(c.length); return Buffer.concat([n, c]); };
      const morceaux = [];
      for await (const m of process.stdin) { morceaux.push(m); const b = Buffer.concat(morceaux); if (b.length >= 4 && b.length >= 4 + b.readUInt32LE(0)) break; }
      const demande = JSON.parse(Buffer.concat(morceaux).toString('utf8', 4));
      const tout = Buffer.concat([t({ part: demande.text + ' é' }), t({ part: '2' }), t({ done: true })]);
      process.stdout.write(tout.subarray(0, 7));
      await new Promise((r) => setTimeout(r, 50));
      process.stdout.write(tout.subarray(7));
      process.argv[2] === 'studio://app/' || process.exit(3);`;
    const r = preparer({ script });
    const liaisons = new Liaisons(() => ({ exe: r.exe, args: r.args, dossier: preparerLiaison({ ...r, cle: 'v' }) }));
    const recus = [];
    const id = '11111111-2222-3333-4444-555555555555';
    liaisons.ouvrir(id, (e) => recus.push(e));
    liaisons.poster(id, { agent: 'codex', text: 'bonjour' });
    await attendre(() => recus.some((e) => e.fin));
    expect(recus).toEqual([
      { message: { part: 'bonjour é' } },
      { message: { part: '2' } },
      { message: { done: true } },
      { fin: true, erreur: RUPTURES.sortie },
    ]);
    expect(liaisons.nombre).toBe(0);
  });

  test('un programme introuvable se signale comme Chrome, sans bloquer le port', async () => {
    const r = preparer({ script: '', exe: join(tmpdir(), 'absent', 'liaison') });
    const liaisons = new Liaisons(() => ({ exe: r.exe, args: r.args, dossier: preparerLiaison({ ...r, cle: 'v' }) }));
    const recus = [];
    liaisons.ouvrir('11111111-2222-3333-4444-555555555556', (e) => recus.push(e));
    await attendre(() => recus.length > 0);
    expect(recus).toEqual([{ fin: true, erreur: RUPTURES.demarrage }]);
  });

  test.skipIf(process.platform === 'win32')(
    'fermer le port arrête l’hôte et l’agent qu’il a lancé, même s’il ignore la fin',
    async () => {
      const pids = join(dossier(), 'pids.json');
      const script = `
      import { spawn } from 'node:child_process';
      import { writeFileSync } from 'node:fs';
      const agent = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
      writeFileSync(${JSON.stringify(pids)}, JSON.stringify({ hote: process.pid, agent: agent.pid }));
      process.stdin.resume();
      process.on('SIGTERM', () => {});
      setInterval(() => {}, 1000);`;
      const r = preparer({ script });
      const liaisons = new Liaisons(() => ({ exe: r.exe, args: r.args, dossier: preparerLiaison({ ...r, cle: 'v' }) }));
      const recus = [];
      const id = '11111111-2222-3333-4444-555555555557';
      liaisons.ouvrir(id, (e) => recus.push(e));
      await attendre(() => existsSync(pids));
      const { hote, agent } = JSON.parse(readFileSync(pids, 'utf8'));
      liaisons.fermer(id, 100);
      await attendre(() => !vivant(hote) && !vivant(agent), 10000);
      await attendre(() => recus.some((e) => e.fin));
    },
    15000,
  );

  test.skipIf(process.platform === 'win32')(
    'à la sortie de l’app, un hôte qui ignore l’arrêt est forcé, avec son agent',
    async () => {
      const pids = join(dossier(), 'pids.json');
      const script = `
      import { spawn } from 'node:child_process';
      import { writeFileSync } from 'node:fs';
      const agent = spawn(process.execPath, ['-e', "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"], { stdio: 'ignore' });
      writeFileSync(${JSON.stringify(pids)}, JSON.stringify({ hote: process.pid, agent: agent.pid }));
      process.on('SIGTERM', () => {});
      setInterval(() => {}, 1000);`;
      const r = preparer({ script });
      const liaisons = new Liaisons(() => ({ exe: r.exe, args: r.args, dossier: preparerLiaison({ ...r, cle: 'v' }) }));
      liaisons.ouvrir('11111111-2222-3333-4444-555555555558', () => {});
      await attendre(() => existsSync(pids));
      const { hote, agent } = JSON.parse(readFileSync(pids, 'utf8'));
      await liaisons.toutArreter(200);
      expect(liaisons.nombre).toBe(0);
      await attendre(() => !vivant(hote) && !vivant(agent), 3000);
    },
    15000,
  );
});
