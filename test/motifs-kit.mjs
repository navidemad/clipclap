import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

/** Les exemples attendus viennent du guide, même si le Kit a oublié de monter toute une rubrique. */
export function motifsKit() {
  const section = readFileSync('DESIGN.md', 'utf8')
    .split(/^## /m)
    .find((s) => s.startsWith('4. Composants'));
  const dir = 'docs/design/ecrans';
  const fiches = readdirSync(dir).filter((nom) => nom.endsWith('.md'));
  const liens = [...section.matchAll(/\((docs\/design\/ecrans\/[^)]+\.md)\)/g)].map((m) => m[1]);
  assert.deepEqual(liens.sort(), fiches.map((nom) => `${dir}/${nom}`).sort(), 'Chaque fiche doit être accessible depuis le guide');
  const sections = liens.map((chemin) => {
    const liste = readFileSync(chemin, 'utf8')
      .split(/^## /m)
      .find((s) => /^Motifs du Kit UI\s*$/m.test(s));
    assert.match(liste, /^- \*\*/m, chemin);
    return liste;
  });
  sections.push(section);
  return [...sections.join('\n').matchAll(/^- \*\*([^*]+)\*\*/gm)].map((m) => m[1]);
}
