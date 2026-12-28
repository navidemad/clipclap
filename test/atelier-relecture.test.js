// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { assembler, lireDocuments, lirePrecedent, positions, remplir, tailleJpeg } from '../scripts/atelier/donnees.mjs';
import { groupes } from '../scripts/essai/parcours-tino.mjs';

const vue = (titre) => ({ titre, source: 'src/components/App.svelte', cible: null, elements: [] });
const releve = {
  fenetre: { width: 1800, height: 1000 },
  vues: { E01: vue('Avant l’export'), E05: vue('Publication'), N06: vue('Personnage'), N16: vue('Ton') },
};
const tailles = new Map([
  ['E01', { w: 1800, h: 1000 }],
  ['E05', { w: 1800, h: 1400 }],
  ['N06', { w: 1800, h: 1000 }],
  ['N16', { w: 1800, h: 1000 }],
]);
const base = { tour: 3, releve, tailles, groupes, identite: { version: '1.0.0', revision: 'abc1234', mention: 'Images produites par IA' } };
const precedent = {
  vues: [
    { id: 'E04', titre: 'Film exporté', w: 1800, h: 1000 },
    { id: 'E05', titre: 'Publication', w: 1800, h: 1000 },
    { id: 'P03', titre: 'Projets', w: 1800, h: 1000 },
  ],
};
const doc = (id, data) => `${JSON.stringify({ notice: 'texte ajouté', data, id, version: 1 })}`;

// Le créateur a noté ses remarques une à une : en perdre une entre deux tours lui fait croire qu’elle est traitée.
test('chaque remarque du tour précédent se retrouve à côté de son nouvel écran, et celles qu’aucun écran ne reprend sont nommées', () => {
  const remarques = lireDocuments(
    [
      doc('v2-E04', { texte: '- Je te laisse décider' }),
      doc('v2-E05', { texte: '- Oui' }),
      doc('v2-P03', { texte: '- Il manque une bordure' }),
      doc('v1-E05', { texte: 'ancienne remarque' }),
    ].join('\n'),
  );
  const zones = lireDocuments(doc('v2-E05', { zones: [{ ligne: 0, x: 1, y: 2, l: 30, h: 40, guide: 'A', repere: '' }] }));
  const { donnees, oubliees } = assembler({
    ...base,
    precedent,
    remarques,
    zones,
    reperes: { E05: [[100, 100, 200, 50, 'Te va ?']] },
    avant: { E05: ['E05', 'E04'] },
  });
  expect(donnees.vues.map((v) => [v.id, v.avant])).toEqual([['E05', ['E05', 'E04']]]);
  expect(donnees.anciens.E05).toMatchObject({ texte: '- Oui', zones: [{ ligne: 0, x: 1, y: 2, l: 30, h: 40 }] });
  expect(donnees.anciens.E04.texte).toBe('- Je te laisse décider');
  expect(oubliees).toEqual(['P03']);
});

test('sans préfixe, les remarques du tout premier atelier se relisent encore', () => {
  const { donnees } = assembler({
    ...base,
    tour: 2,
    precedent,
    remarques: lireDocuments(doc('E05', { texte: 'Trop petit' })),
    faits: { E05: 'agrandi.' },
  });
  expect(donnees.anciens.E05.texte).toBe('Trop petit');
});

test('seuls les écrans qui demandent un avis paraissent, dans l’ordre du parcours et non des numéros', () => {
  const reperes = Object.fromEntries(['N06', 'N16', 'E01'].map((id) => [id, [[100, 100, 200, 50, 'Te va ?']]]));
  expect(assembler({ ...base, reperes, ordre: ['N16', 'N06'] }).donnees.vues.map((v) => v.id)).toEqual(['N16', 'N06', 'E01']);
  expect(assembler({ ...base, tous: true }).donnees.vues).toHaveLength(4);
  expect(() => assembler(base)).toThrow(/Aucun écran/);
});

// Un repère mal posé fait répondre à côté : mieux vaut refuser la page que la publier.
test('un repère hors de la capture ou un écran inconnu arrête l’assemblage', () => {
  expect(() => assembler({ ...base, reperes: { E01: [[1900, 100, 200, 50, 'Où ?']] } })).toThrow(/E01 hors de la capture/);
  expect(() => assembler({ ...base, reperes: { E99: [[1, 1, 200, 50, 'Où ?']] } })).toThrow(/E99.*absent du relevé/);
  const { guides } = assembler({ ...base, reperes: { E01: [[1700, 2, 200, 50, '« Prêt » : clair ?', 'bas']] } }).donnees;
  expect(guides.E01).toEqual([{ x: 1696, y: 0, l: 104, h: 56, q: '«\u00a0Prêt\u00a0»\u00a0: clair\u00a0?', pastille: 'bas' }]);
});

test('une remarque ne peut pas sortir des données de la page, et la page se relit au tour suivant', () => {
  const donnees = { tour: 3, vues: [], faits: { E01: '</script><script>alert(1)</script> $& $1' } };
  const page = remplir(readFileSync('scripts/atelier/page.html', 'utf8'), donnees);
  expect(page).not.toContain('<script>alert(1)');
  expect(lirePrecedent(page)).toEqual(donnees);
  expect(lirePrecedent(JSON.stringify(donnees))).toEqual(donnees);
});

test('un fichier de remarques illisible ne passe pas pour une absence de remarques', () => {
  expect(lireDocuments('').size).toBe(0);
  expect(() => lireDocuments('Erreur : accès refusé')).toThrow(/Aucun document lu/);
});

test('la taille d’une capture se lit dans le fichier, sans outil du système', () => {
  const entete = Buffer.from('ffd8ffe000104a46494600010100000100010000ffc400040000ffc0000b080448070801011100', 'hex');
  expect(tailleJpeg(entete)).toEqual({ w: 1800, h: 1096 });
  expect(() => tailleJpeg(Buffer.from('ffd8ffe00004abcd', 'hex'))).toThrow(/illisible/);
});

test('la liste des positions tait les doublons et les petits boutons, sauf demande', () => {
  const element = (balise, boite, texte) => ({ balise, role: null, boite, texte });
  const lu = {
    vues: {
      E01: {
        titre: 'Export',
        cible: null,
        elements: [
          element('section', [0, 0, 500, 300], 'Film'),
          element('div', [0, 0, 500, 300], 'Film'),
          element('button', [5, 5, 80, 40], 'Créer'),
        ],
      },
      N06: { titre: 'Personnage', cible: null, elements: [] },
    },
  };
  expect(positions(lu, /^E/)).toBe('# E01 Export\nsection 0,0,500,300 Film');
  expect(positions(lu, /^E/, true)).toContain('button 5,5,80,40 Créer');
});
