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

test('les consignes ne nomment aucun générateur vidéo : l’utilisateur choisit le sien dans les réglages', () => {
  // Le même texte sert pour Grok, Happy Wan et Magi 2. Un nom écrit ici ressort dans le scénario de tous les autres
  expect(metaprompt).not.toMatch(/grok|happy ?wan|magi ?2|higgsfield/i);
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
  expect(read('src/components/SettingsWriting.svelte')).not.toMatch(/metaprompt/i);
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

test('les trois modules confient le plan visuel au scénariste avant que Grok reçoive le texte figé', () => {
  const section = metaprompt.split('### PLAN VISUEL')[1]?.split('### MODULE DIALOGUE')[0];
  expect(section).toMatch(/90 à 130 mots en anglais/);
  expect(section).toContain('@image1');
  expect(section).toContain('profondeur de champ');
  expect(section).toContain('autonome');
  expect(metaprompt).not.toMatch(/ANIMATION RULES|CRITICAL RULE|OUVERTURE COMMUNE|AUDIO:|NEGATIVE:|OUTPUT:/i);
});

test('Grok ne reçoit que les mots à prononcer sur chaque ligne de réplique', () => {
  expect(metaprompt).toMatch(/RULE 55.*ligne de voix du locuteur.*paroles exactes.*Rien après le guillemet fermant/);
  expect(metaprompt).not.toMatch(/intonation[^\n]*parenthèses[^\n]*dans la réplique/i);
  const lignes = metaprompt.match(/^RÉPLIQUE \d+ — .+$/gm);
  expect(lignes).toHaveLength(4);
  for (const ligne of lignes) expect(ligne).toMatch(/^RÉPLIQUE \d+ — [^:]+ : "[^"()\n]+"$/);
});

test('les exemples destinés au scénariste donnent un seul plan complet sans envoyer les repères du montage à Grok', async () => {
  const { previewPackage, lireSon, repliques, direction } = await import('../src/lib/parse');
  const { dialogueCheck } = await import('../src/lib/dialogueCheck');
  for (const version of ['normale', 'dynamique', 'muette']) {
    const bloc = metaprompt.split('**Exemple de rendu conforme — version ' + version)[1];
    const [entete, prompt] = bloc.split('```');
    const exemple = entete.slice(entete.indexOf('### 🎬')) + '```' + prompt + '```';
    const md = '# HISTOIRE : Essai\n## SCÈNE 1 — Plan — 6 secondes\n### PROMPT IMAGE\n```\nImage\n```\n' + exemple + '\n[FIN DU PACKAGE]';
    const { pkg, complete } = previewPackage(md);
    expect(complete).toBe(true);
    const [scene] = pkg.scenes;
    expect(scene.vid).toBe(prompt.trim());
    expect(scene.vid).not.toMatch(/RÉALISATION|DISCIPLINE/);
    const mots = scene.vid.split('\n')[0].split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(90);
    expect(mots).toBeLessThanOrEqual(130);
    expect(lireSon(scene.vid)).toBeDefined();
    expect(direction(scene).silent).toBe(version === 'muette');
    expect(repliques(scene.vid)).toHaveLength(version === 'muette' ? 0 : 2);
    expect(dialogueCheck(scene).issues).toEqual([]);
  }
});

test('l’ambiance demandée au scénariste existe dans le catalogue, sinon le film perd ses suggestions de musique', async () => {
  const { catalogue, suggestions } = await import('../src/lib/musiques');
  const [, liste] = metaprompt.match(/^Musique : \[([^\]]+)\], scène \[n\] — /m);
  const ambiances = liste.split(/, | ou /);
  expect(ambiances.sort()).toEqual([...new Set(catalogue.map((s) => s.ambiance))].sort());
  for (const a of ambiances) expect(suggestions([`Musique : ${a}, scène 1 — la chute.`], [{ n: 1 }])).toHaveLength(3);
});

test('les répliques ne sont pas réécrites en fin de package : le Studio les a déjà et la réponse serait coupée plus tôt', () => {
  expect(metaprompt).not.toMatch(/SCRIPT COMPLET|tableau de script|PROPOSITION DE L'AUTRE VERSION/i);
  const titres = metaprompt.split('## 🧩 TITRES DU PACKAGE')[1].split('- **Le titre')[0];
  expect(titres).toMatch(/TEST DU PETIT COUSIN\n## 🖼️ MINIATURE\n.*\n\n\[FIN DU PACKAGE\]/);
});

test('la proposition finit par ses répliques, pour relire les dialogues sans que le Studio les cherche dans le texte', async () => {
  const { profilEcriture } = await import('../src/lib/profils');
  expect(profilEcriture(metaprompt, 'scenario')).toContain('« ## Répliques »');
});

test('les répartitions en scènes longues tiennent leur durée : le Studio refuse un scénario dont le total est faux', () => {
  const regle = metaprompt.split('**SCÈNES LONGUES —')[1].split('**Règles de durée :**')[0];
  const lignes = [...regle.matchAll(/\| \**(\d+)\** \| \**([^|]*×[^|]*?)\** \| \**(\d+) s\** \|/g)];
  expect(lignes).toHaveLength(3);
  for (const [, scenes, repartition, total] of lignes) {
    const parts = [...repartition.matchAll(/(\d+) × (\d+) s/g)].map((m) => [+m[1], +m[2]]);
    expect(parts.reduce((a, [n]) => a + n, 0)).toBe(+scenes);
    expect(parts.reduce((a, [n, s]) => a + n * s, 0)).toBe(+total);
  }
});

test('un jeu de mots sur l’espèce est permis partout ou nulle part : une seule interdiction oubliée suffit à l’empêcher', () => {
  const loi = metaprompt.split('# 🧍 LOI HUMAINE')[1].split('\n# ')[0];
  const regle = loi.split('\n').find((l) => l.startsWith('**JEUX DE MOTS PERMIS'));
  // Sans sens humain, la réplique ne se comprend plus et l'histoire devient une histoire de fruits.
  expect(regle).toMatch(/sens humain/);
  for (const ligne of metaprompt.split('\n').filter((l) => /jeux? de mots/i.test(l) && l !== regle))
    expect(ligne).toContain('JEUX DE MOTS PERMIS');
  // La plaisanterie reste dans les mots : un corps abîmé à l'image changerait le personnage d'une scène à l'autre.
  expect(metaprompt).toMatch(/RULE 100 — MATIÈRE INTACTE.*jamais arrachée, coupée, épluchée/);
});

test('le temps fort muet n’ouvre jamais le film : la première réplique doit retenir le spectateur', () => {
  const section = metaprompt.split('## ⏱️ SCÈNE À TEMPS FORT')[1].split('\n## ')[0];
  expect(section).toMatch(/scène 1.*première réplique/i);
  expect(metaprompt.split('\n').find((l) => l.startsWith('**RULE 74 —'))).toMatch(/sauf en scène 1/);
});
