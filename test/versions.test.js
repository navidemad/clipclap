import { expect, test } from 'vitest';
import { checkVersion, needsFullSuite, nextVersion } from '../scripts/ci/versions.mjs';

const base = 'a'.repeat(40);
const before = { version: '0.9.9', build: { appId: 'fr.studio.local' } };
const after = { ...before, version: '0.10.0' };
const previous = '## 0.9.0\n\n- Ancienne note.\n';
const notes = `## 0.10.0\n\n<!-- base ${base} canal 0.9.0 -->\n\n- Retrouve tes films.\n\n${previous}`;
const release = { base, before, after, notes, previous, files: ['CHANGELOG.md', 'desktop/package.json'], branch: 'codex/release-studio' };

test('deux PR de contenu, de liaison ou de bureau peuvent partir de la même version', () => {
  for (const file of ['src/lib/messages.ts', 'scripts/acp/hote.mjs', 'desktop/src/main.ts', 'desktop/package.json']) {
    expect(() => checkVersion({ before, after: { ...before, build: {} }, files: [file], branch: 'codex/fix' })).not.toThrow();
  }
});

test('une PR ordinaire ne réserve ni numéro ni notes, même dans une pile', () => {
  for (const branch of ['codex/fix', 'codex/release-studio-autre']) {
    expect(() => checkVersion({ ...release, branch })).toThrow(/ordinaire/);
    expect(() => checkVersion({ ...release, branch, after: before })).toThrow(/ordinaire/);
  }
  expect(() => checkVersion({ ...release, root: { version: '0.64.8' } })).toThrow(/racine/);
});

test('la PR de release et son commit sur main portent exactement la même livraison', () => {
  expect(nextVersion('0.9.9', 'patch')).toBe('0.9.10');
  expect(nextVersion('0.9.9', 'minor')).toBe('0.10.0');
  expect(checkVersion(release)).toBe('0.10.0');
  expect(checkVersion({ ...release, branch: undefined })).toBe('0.10.0');
});

test('refuser une release périmée, sans notes, mêlée à du code ou qui réécrit le passé', () => {
  for (const change of [
    { base: 'b'.repeat(40) },
    { notes: notes.replace('0.10.0', '0.10.1') },
    { notes: notes.replace('- Retrouve tes films.', '') },
    { notes: notes.replace('Ancienne', 'Nouvelle') },
    { files: [...release.files, 'src/lib/draft.ts'] },
    { after: { ...after, build: {} } },
    { after: before },
    { after: { ...after, version: '0.9.8' } },
    { after: { ...after, version: '0.10.0-beta' } },
  ])
    expect(() => checkVersion({ ...release, ...change })).toThrow();
});

test('le diff déjà validé suffit pour distinguer une PR ordinaire des releases et des changements de CI', () => {
  expect(needsFullSuite(['src/lib/parse.ts', 'scripts/acp/hote.mjs', 'desktop/package.json'])).toBe(false);
  expect(needsFullSuite(release.files)).toBe(true);
  for (const file of ['.tool-versions', 'scripts/ci/local.mjs', '.github/workflows/ci.yml']) expect(needsFullSuite([file])).toBe(true);
});

test('le verrou de release doit suivre la version du bureau sans modifier les dépendances', () => {
  const lock = (version) => JSON.stringify({ workspaces: { desktop: { name: 'clipclap-desktop', version } }, packages: {} }, null, 2);
  const updated = {
    ...release,
    root: { workspaces: ['desktop'] },
    files: [...release.files, 'bun.lock'],
    lockBefore: lock(before.version),
    lockAfter: lock(after.version),
  };
  expect(checkVersion(updated)).toBe(after.version);
  expect(() => checkVersion({ ...updated, files: release.files })).toThrow();
  for (const lockAfter of [lock(before.version), lock('0.12.0'), updated.lockAfter.replace('{}', '{"autre": []}')])
    expect(() => checkVersion({ ...updated, lockAfter })).toThrow();
});
