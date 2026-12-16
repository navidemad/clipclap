import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// Impeccable 4.13.16, distribution Claude déjà compilée. Ne jamais remplacer le lien .claude/skills.
const revision = '637e3adaa1adc72a38bbb80c82e1f200f239ceec';
const empreinte = 'b096d90cc8901991501de8c09b8453af7179645b836f80b536fdb6b01e35d677';
const racine = '.agents/skills';
const cible = join(racine, 'impeccable');

function verifier(dossier) {
  const skill = readFileSync(join(dossier, 'SKILL.md'), 'utf8');
  if (!/^version: 4\.13\.16\r?$/m.test(skill)) throw new Error(`Version inattendue dans ${dossier}. Installation existante conservée.`);
  for (const nom of ['reference/critique.md', 'reference/audit.md', 'scripts/impeccable', 'scripts/impeccable.cmd']) {
    if (!existsSync(join(dossier, nom))) throw new Error(`Fichier manquant dans ${dossier} : ${nom}`);
  }
}

if (realpathSync('.claude/skills') !== realpathSync(racine)) throw new Error('Rétablis le lien .claude/skills vers ../.agents/skills.');
if (existsSync(cible)) verifier(cible);
else {
  const temp = mkdtempSync(join(racine, '.installation-'));
  try {
    const reponse = await fetch(`https://codeload.github.com/pbakaus/impeccable/tar.gz/${revision}`, {
      signal: AbortSignal.timeout(90000),
    });
    if (!reponse.ok) throw new Error(`Téléchargement impossible (HTTP ${reponse.status})`);
    const archive = Buffer.from(await reponse.arrayBuffer());
    if (createHash('sha256').update(archive).digest('hex') !== empreinte)
      throw new Error('Archive Impeccable inattendue. Installation annulée.');
    execFileSync('tar', ['-xzf', '-', '-C', temp, '--strip-components=3', `impeccable-${revision}/.claude/skills/impeccable`], {
      input: archive,
    });
    const dossier = join(temp, 'impeccable');
    verifier(dossier);
    renameSync(dossier, cible);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
console.log('Impeccable prêt dans .claude/skills. Lance /impeccable critique ou /impeccable audit dans Claude Code.');
