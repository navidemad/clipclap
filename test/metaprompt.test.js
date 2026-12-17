/* Le metaprompt envoyé par l'extension ne sert qu'au mode 3 (refaire une vidéo virale). */
import { expect, test } from 'vitest';
import { read } from './load.js';

const metaprompt = read('src/public/metaprompt.txt');

test('aucune consigne des modes 1 et 2 ne reste dans le metaprompt du mode 3', () => {
  // Ces consignes (lots de 10 scénarios, menu, images de personnages fournies) coûtent des tokens à chaque film
  // et peuvent pousser Claude à proposer une liste de scénarios au lieu d'adapter la vidéo source
  for (const reste of ['lot de 10', 'Tape un numéro', 'ENCORE pour', '(Cas A)', 'BANQUE DE STYLES', 'DIVERSITÉ DES ENJEUX', '1️⃣']) {
    expect(metaprompt).not.toContain(reste);
  }
});

test('les images clés de la vidéo source ne servent jamais de modèle de personnage', () => {
  // L'extension joint 6 images de la vidéo d'origine : les personnages doivent pourtant être remplacés
  expect(metaprompt).toContain('jamais à recopier leur design');
});

test("l'extension envoie toujours metaprompt.txt, sans fichier de remplacement", () => {
  // Un metaprompt de remplacement contournerait le contrat « TITRES DU PACKAGE » testé ailleurs
  const src = read('src/lib/draft.svelte.ts');
  const fn = src.slice(src.indexOf('export const metaprompt ='), src.indexOf('});', src.indexOf('export const metaprompt =')));
  expect(fn).toContain("fetch('/metaprompt.txt')");
  expect(fn).not.toContain('stockage');
  expect(read('src/components/SettingsView.svelte')).not.toMatch(/metaprompt/i);
});

test('Claude doit livrer les scènes dans le chat pour éviter une seconde génération', () => {
  expect(metaprompt).toContain('Markdown directement dans le chat');
  expect(metaprompt).not.toMatch(/onglet éditeur|fichier HTML|RÈGLE DU FICHIER|bouton Copier|boîte défilante/i);
  expect(metaprompt).toContain('[SUITE]');
});

test('les choix de réalisation proposés au scénariste pilotent les voix et la caméra dans le Studio', async () => {
  const { direction } = await import('../src/lib/parse');
  const choices = [...new Set(metaprompt.match(/^RÉALISATION : .+$/gm))];
  expect(
    choices
      .map((line) => {
        const { mode, silent } = direction(line);
        return mode + (silent ? '-muet' : '-voix');
      })
      .sort(),
  ).toEqual(['action-muet', 'action-voix', 'dialogue-voix', 'emotion-muet', 'emotion-voix']);
  const style = metaprompt.split('**DIRECTIVE DE STYLE DE SCÈNE**')[1].split('**DIRECTIVE DE STYLE PLANCHE**')[0];
  expect(style).toMatch(/Décor photoréaliste.*Personnages seuls en animation 3D.*ombres de contact/);
});

test('une demande originale ou courte ne reçoit pas en fin de prompt un ordre contraire', () => {
  expect(metaprompt).not.toMatch(
    /mode 3 uniquement|toujours sur « refaire une vidéo|minimum absolu : 70|jamais moins de 70|jamais de liste de scénarios/i,
  );
  expect(metaprompt).toMatch(/RULE 96.*IDÉE ORIGINALE/);
  expect(metaprompt).toMatch(/RULE 32.*18 s.*70.*110/);
});
