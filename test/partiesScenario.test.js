import { expect, test } from 'vitest';
import { partiesScenario } from '../src/lib/partiesScenario';
import { fixture } from './load';

const etats = (parties) => Object.fromEntries(parties.map((p) => [p.id, p.etat]));
const partie = (parties, id) => parties.find((p) => p.id === id);
const lu = (p) => p.sections.flatMap((s) => [s.titre, ...s.passages.map((x) => x.texte)]).join('\n');

test('les scènes annoncées ont leur onglet avant d’être écrites, pour voir ce qui reste', () => {
  const debut = fixture('conforme').split('## SCÈNE 2')[0];
  expect(etats(partiesScenario([debut]))).toEqual({
    histoire: 'ecrite',
    personnages: 'ecrite',
    'scene-1': 'encours',
    'scene-2': 'attendue',
    'scene-3': 'attendue',
    miniature: 'attendue',
  });
});

test('une scène se lit sans la syntaxe du format, et ses deux consignes restent distinctes', () => {
  const scene = partie(partiesScenario([fixture('conforme')]), 'scene-1');
  expect(scene.titre).toBe('La Robe Disparue — 6 secondes');
  expect(scene.sections.map((s) => s.titre)).toEqual(['', 'Consignes pour l’image', 'Consignes pour la vidéo']);
  expect(scene.sections[2].passages.filter((p) => p.consigne)).toHaveLength(1);
  expect(lu(scene)).not.toMatch(/#|```/);
});

test('les repères internes ne s’affichent jamais, même reçus à moitié', () => {
  const texte = fixture('compact');
  for (let fin = 1; fin <= texte.length; fin++) {
    const affiche = partiesScenario([texte.slice(0, fin)])
      .map(lu)
      .join('\n');
    expect(affiche).not.toMatch(/\[\[|IMAGE\]|FICHE\]|```|FIN DU PACKAGE|^#/m);
  }
});

test('un titre d’exemple dans une consigne n’ouvre pas d’onglet', () => {
  const parties = partiesScenario(['## SCÈNE 1 — La gare — 6 secondes\n### PROMPT IMAGE\n~~~\n## SCÈNE 8 — Exemple\n~~~\n']);
  expect(partie(parties, 'scene-8')).toBeUndefined();
  expect(lu(partie(parties, 'scene-1'))).toContain('SCÈNE 8');
});

test('une relance garde les scènes déjà reçues et remplace celle qui était coupée, bloc de code ouvert compris', () => {
  const premiere =
    '# HISTOIRE : La clé\nScènes : 2\n## SCÈNE 1 — La gare — 6 secondes\n### PROMPT IMAGE\n```\nLe quai.\n```\n### Version normale : 6 s\n```\nIl court.\n```\n## SCÈNE 2 — Le train — 6 secondes\n### PROMPT IMAGE\n```\nUn wag';
  const attente = partiesScenario([premiere, ''], 2);
  expect(etats(attente)).toMatchObject({ 'scene-1': 'ecrite', 'scene-2': 'encours' });
  const suite = partiesScenario([premiere, '## SCÈNE 2 — Le train — 6 secondes\n### PROMPT IMAGE\n```\nUn wagon vide.\n```\n'], 2);
  expect(lu(partie(suite, 'scene-1'))).toContain('Il court.');
  expect(lu(partie(suite, 'scene-2'))).toContain('Un wagon vide.');
  expect(lu(partie(suite, 'scene-2')).match(/Un wag/g)).toHaveLength(1);
});

test('deux versions vidéo de la même réponse restent toutes les deux lisibles, même après une relance', () => {
  const scene =
    '## SCÈNE 1 — La gare — 6 secondes\n### Version normale : 6 s\n```\nCalme.\n```\n### Version dynamique : 6 s\n```\nRapide.\n```\n';
  const texte = lu(partie(partiesScenario(['# HISTOIRE : La clé\n', scene]), 'scene-1'));
  expect(texte).toContain('Calme.');
  expect(texte).toContain('Rapide.');
});

test('une scène sans sa consigne vidéo n’est pas cochée : le Studio va la redemander', () => {
  const texte = '## SCÈNE 1 — La gare — 6 secondes\n### PROMPT IMAGE\n```\nLe quai.\n```\n## SCÈNE 2 — Le train — 6 secondes\n';
  expect(etats(partiesScenario([texte]))).toMatchObject({ 'scene-1': 'partielle', 'scene-2': 'encours' });
});

test('un nombre de scènes aberrant ne remplit pas l’écran d’onglets', () => {
  expect(partiesScenario(['# HISTOIRE : La clé\nScènes : 90000\n## PERSONNAGES DE RÉFÉRENCE\n']).length).toBeLessThan(70);
});
