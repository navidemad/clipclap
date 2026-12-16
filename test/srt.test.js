/* Sous-titres : buildSrt() produit le SRT que montage.bat incruste dans le film. */
import { expect, test } from 'vitest';
import { fixture, parse } from './load.js';

const { parsePackage, mdToHtml, repliques, buildSrt } = parse;
const scenes = parsePackage(mdToHtml(fixture('conforme'))).scenes;
const cues = (srt) =>
  srt
    .trim()
    .split(/\n\n/)
    .map((b) => {
      const [, time, ...text] = b.split('\n');
      const [a, z] = time.split(' --> ').map((t) => {
        const [h, m, s] = t.replace(',', '.').split(':');
        return +h * 3600 + +m * 60 + +s;
      });
      return { a, z, text: text.join(' ') };
    });

test("les indications de jeu du gabarit ne sont jamais incrustées à l'écran", () => {
  // Le metaprompt impose des indications longues et libres : « (question choquée, intonation qui MONTE très haut) »
  const text = cues(buildSrt(scenes)).map((c) => c.text);
  expect(text).toEqual(['Ma robe ?! Qui a fait ça ?', "Je n'ai rien vu.", "C'était toi. Depuis le début."]);
  expect(text.join(' ')).not.toMatch(/[()]/);
});

test('la ponctuation française est gardée (espace avant ?! conservée)', () => {
  expect(repliques('RÉPLIQUE 1 — L\'HOMME (droite) : "Une enveloppe ?! (choqué) Je vais tout dire."')).toEqual([
    'Une enveloppe ?! Je vais tout dire.',
  ]);
});

test('chaque réplique reste dans la fenêtre de sa scène, vidéos mises bout à bout', () => {
  // Scènes de 6, 6 et 10 s : un décalage ferait parler un personnage pendant la scène suivante
  const [c1, c2, c3] = cues(buildSrt(scenes));
  expect(c1.a).toBeCloseTo(0.2);
  expect(c1.z).toBeCloseTo(5.8);
  expect(c2.a).toBeCloseTo(6.2);
  expect(c2.z).toBeCloseTo(11.8);
  expect(c3.a).toBeCloseTo(12.2);
  expect(c3.z).toBeCloseTo(21.8);
});

test("plusieurs répliques d'une scène se partagent sa durée au prorata des mots", () => {
  const vid = 'RÉPLIQUE 1 — A (gauche) : "Un deux trois."\nRÉPLIQUE 2 — B (droite) : "Un."';
  const [a, b] = cues(buildSrt([{ dur: 10, vid }]));
  expect(a.z - a.a).toBeCloseTo((9.6 * 3) / 4);
  expect(b.a).toBeCloseTo(a.z);
  expect(b.z).toBeCloseTo(9.8);
});

test("l'aperçu TikTok affiche la réplique que le film montrera au même instant", () => {
  // L'aperçu et le SRT partagent subtitleCues : un écart ferait valider des sous-titres qui ne sont pas ceux du film
  const list = parse.subtitleCues(scenes);
  expect(cues(buildSrt(scenes)).map((c) => c.text)).toEqual(list.map((c) => c.text));
  expect(parse.cueAt(list, 3)).toBe('Ma robe ?! Qui a fait ça ?');
  expect(parse.cueAt(list, 6.0)).toBe('');
  expect(parse.cueAt(list, 15)).toBe("C'était toi. Depuis le début.");
  expect(list.map((c) => c.scene)).toEqual([0, 1, 2]);
});

test("l'aperçu TikTok et le montage utilisent le même style de sous-titres", async () => {
  // Sinon l'aperçu ferait valider une taille ou une marge qui ne sont pas celles du film
  const { SUB_STYLE, montage } = await import('../src/lib/montage');
  const { SH, BAT } = montage(['01-scene.mp4']);
  for (const script of [SH, BAT]) {
    for (const k of [
      `FontSize=${SUB_STYLE.font}`,
      `Outline=${SUB_STYLE.outline}`,
      `MarginV=${SUB_STYLE.marginV}`,
      `MarginL=${SUB_STYLE.marginL}`,
      `MarginR=${SUB_STYLE.marginR}`,
    ])
      expect(script).toContain(k);
  }
});

test("les sous-titres incrustés restent hors des zones que l'application recouvre sur le téléphone", async () => {
  // Sous la colonne d'icônes ou sous la légende, la réplique n'est plus lisible sur TikTok
  const { SUB_STYLE: S, PHONE_ZONES: Z } = await import('../src/lib/montage');
  const pctW = (v) => (v / S.refWidth) * 100;
  const pctH = (v) => (v / S.refHeight) * 100;
  // Une ligne de sous-titre occupe, depuis le bas : marge basse puis hauteur d'une ligne (taille + contour)
  const lineBottom = pctH(S.marginV);
  const lineTop = pctH(S.marginV + S.font + 2 * S.outline);
  expect(lineBottom).toBeGreaterThanOrEqual(Z.bottom);
  // La ligne est à la hauteur de la colonne d'icônes : elle doit passer à sa gauche
  const lineFromTop = [100 - lineTop, 100 - lineBottom];
  if (lineFromTop[1] > Z.rightFrom && lineFromTop[0] < Z.rightTo) expect(pctW(S.marginR)).toBeGreaterThanOrEqual(Z.right);
  // Marges égales : la réplique reste centrée dans le cadre
  expect(S.marginL).toBe(S.marginR);
  // Taille lisible sur un téléphone, sans couvrir l'image (3 à 4 % de la hauteur)
  expect(pctH(S.font)).toBeGreaterThanOrEqual(3);
  expect(pctH(S.font)).toBeLessThanOrEqual(4);
});

test('la pause de la cheffe reste sans texte sans redécouper les anciens films', () => {
  const scene = { vid: fixture('pause'), dur: 6 };
  expect(cues(buildSrt([scene]))).toHaveLength(1);
  const timing = [
    { start: 0, end: 1.3 },
    { start: 3.3, end: 5.2 },
  ];
  expect(cues(buildSrt([{ ...scene, timing }]))).toEqual([
    { a: 0, z: 1.3, text: "J'étais boursière aussi." },
    { a: 3.3, z: 5.2, text: "Regarde ce que j'ai fait de ma tache." },
  ]);
});
