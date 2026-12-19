// @vitest-environment node
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { signerIndex } from '../desktop/src/index-signe.ts';
import { replaceChannel, verifyLot } from '../scripts/release/ci.mjs';
import { digest, inputs, proof, signed, staged, verifyMerge } from '../scripts/release/publication.mjs';
import { exeName, montage, sourceName } from '../scripts/release/qualifier.mjs';

const { gh, keys } = vi.hoisted(() => ({ gh: vi.fn(), keys: {} }));
vi.mock('../scripts/release/depot.mjs', () => ({ gh, repo: 'studio/test' }));
vi.mock('../desktop/src/cles.ts', () => ({ CLES: keys }));
const sha = 'a'.repeat(64);
const other = 'b'.repeat(64);
const version = '0.10.0';

test('un main plus récent ou une PR ordinaire verte ne donne pas le droit de publier son contenu', () => {
  const pr = {
    merged_at: 'hier',
    merge_commit_sha: sha,
    base: { ref: 'main' },
    head: { ref: 'codex/release-studio', repo: { full_name: 'studio/test' } },
  };
  const ci = { head_sha: sha, head_branch: 'main', event: 'push', conclusion: 'success' };
  expect(() => verifyMerge(sha, [pr], [ci])).not.toThrow();
  for (const wrong of [
    { ...pr, merge_commit_sha: other },
    { ...pr, merged_at: null },
    { ...pr, head: { ...pr.head, ref: 'correctif' } },
    { ...pr, head: { ...pr.head, repo: { full_name: 'fork/test' } } },
  ]) {
    expect(() => verifyMerge(sha, [wrong], [ci])).toThrow('fusion');
  }
  for (const wrong of [
    { ...ci, head_sha: other },
    { ...ci, event: 'pull_request' },
    { ...ci, conclusion: 'failure' },
  ]) {
    expect(() => verifyMerge(sha, [pr], [wrong])).toThrow('CI');
  }
});

const file = (name) => ({ name, state: 'uploaded', size: 10, digest: `sha256:${sha}` });

test('la reprise Windows est liée au commit, au lot Windows et aux sources des deux FFmpeg', () => {
  const plan = { sha, sources: [sourceName('.')], tools: ['lot.tgz', montage], appTag: 'app', toolsTag: 'tools' };
  const expected = proof(plan, () => `sha256:${sha}`);
  const app = { target_commitish: sha, draft: true, assets: plan.sources.map(file) };
  const tools = { target_commitish: sha, draft: true, assets: plan.tools.map(file) };
  gh.mockImplementation((_, path, ...args) => {
    if (path.endsWith('per_page=100')) return args.at(-1).includes('"app"') ? '1' : '2';
    if (path.includes('matching-refs')) return '[]';
    return JSON.stringify(path.endsWith('/1') ? app : tools);
  });
  expect(staged(plan, expected)).toEqual({ app, tools });
  for (const asset of [...app.assets, ...tools.assets]) {
    asset.digest = `sha256:${other}`;
    expect(() => staged(plan, expected)).toThrow('diffèrent');
    asset.digest = `sha256:${sha}`;
  }
  expect(() => staged({ ...plan, sha: other }, expected)).toThrow('autre révision');
  tools.assets.pop();
  expect(() => staged(plan, expected)).toThrow('absent');
});

test('un index signé ne suffit pas si l’installateur Windows a été remplacé après l’envoi', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  keys.essai = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
  const targets = ['win32-x64'];
  const fichiers = Object.fromEntries(targets.map((nom) => [nom, { nom, taille: 10, sha256: sha }]));
  gh.mockReturnValue(
    signerIndex({ format: 1, canal: 'coquille', version, publie: new Date().toISOString(), fichiers }, privateKey, 'essai'),
  );
  const entry = { assets: targets.map(file) };
  expect(() => signed(entry, 'coquille', version)).not.toThrow();
  entry.assets[0].digest = `sha256:${other}`;
  expect(() => signed(entry, 'coquille', version)).toThrow('win32-x64');
});

test('une coupure après le retrait du canal restaure l’ancien index sans écraser un envoi concurrent', () => {
  for (const assets of [[], [{ name: 'coquille.json' }]]) {
    gh.mockReset()
      .mockImplementationOnce(() => {
        throw new Error('Interruption');
      })
      .mockReturnValueOnce('1')
      .mockReturnValueOnce(JSON.stringify({ assets }));
    expect(() => replaceChannel('nouveau', 'ancien')).toThrow('Interruption');
    const writes = gh.mock.calls.filter(([action]) => action === 'release');
    expect(writes[0]).toEqual(['release', 'upload', 'canal-coquille', '--clobber', 'nouveau']);
    if (assets.length) expect(writes).toHaveLength(1);
    else expect(writes[1]).toEqual(['release', 'upload', 'canal-coquille', 'ancien']);
  }
});

test('la signature refuse tout remplacement entre Windows et Ubuntu, y compris les sources et l’EXE', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lot-'));
  try {
    const plan = { ...inputs(sha, 'recette'), version };
    expect(plan.tools).toEqual(['outils-recette-win32-x64.tar.gz', montage]);
    expect(plan.sources).toEqual([sourceName('.')]);
    const files = [...plan.tools, ...plan.sources, exeName(version)];
    for (const name of files) writeFileSync(join(dir, name), name);
    const hash = (name) => digest(join(dir, name));
    const expected = proof(plan, hash);
    const exe = hash(exeName(version));
    const check = () => verifyLot(plan, dir, expected, exe);
    expect(check).not.toThrow();
    for (const name of files) {
      writeFileSync(join(dir, name), 'autre');
      expect(check).toThrow('diffèrent');
      writeFileSync(join(dir, name), name);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
