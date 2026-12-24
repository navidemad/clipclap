/* Sous-titres mot par mot : découpage, calage, couleur du personnage et fichier incrusté dans le film. */
import { describe, expect, test } from 'vitest';
import { buildAss } from '../src/lib/ass';
import { COULEUR_HORS_CHAMP, couleurLisible, couleursPersonnages, luminance, teintes } from '../src/lib/couleurs';
import { checkedMix, defaultMix, fontChoices } from '../src/lib/mix';
import { montage, SUB_STYLE } from '../src/lib/montage';
import { decouperMots, groupeA, grouperMots, groupesMots, minuterMots } from '../src/lib/motsSousTitres';
import { parlant } from '../src/lib/parse';

const vid = `RÉPLIQUE 1 — JADITO (sec) : "Tu vaux vingt euros, tu travailles pas ici !"
RÉPLIQUE 2 — MIELINO (calme) : "Appelle ton directeur, il m'attend."`;
// Passages parlés mesurés dans la vraie vidéo de l'essai du 23 décembre 2026.
const voix = [
  { start: 0.8, end: 1.62 },
  { start: 1.84, end: 2.56 },
  { start: 3.28, end: 4.52 },
];
const couleurs = { JADITO: '#38f631', MIELINO: '#f6a131' };
const groupes = groupesMots([{ vid, dur: 6.03, voix }], 10, (qui) => couleurs[qui]);
const textes = (liste) => liste.map((g) => g.mots.map((m) => m.text).join(' '));

describe('découpage', () => {
  test('la ponctuation française reste avec son mot : un « ! » seul s’allumerait comme un mot', () => {
    expect(decouperMots('Quoi ?! Non… « ça » suffit !')).toEqual(['QUOI\u00a0?!', 'NON…', '«\u00a0ÇA\u00a0»', 'SUFFIT\u00a0!']);
    expect(decouperMots('  ')).toEqual([]);
  });
  test('trois mots au plus, et jamais deux phrases dans le même groupe', () => {
    expect(textes(groupes)).toEqual([
      'TU VAUX VINGT',
      'EUROS,',
      'TU TRAVAILLES PAS',
      'ICI\u00a0!',
      'APPELLE TON',
      'DIRECTEUR,',
      "IL M'ATTEND.",
    ]);
  });
  test('à chaque taille, la ligne reste entre les marges : sous la colonne d’icônes elle serait illisible', () => {
    const phrase = 'Personne ne travaille gratuitement anticonstitutionnellement aujourd’hui';
    for (const [font] of fontChoices) {
      const scene = { vid: `RÉPLIQUE 1 — A : "${phrase}"`, dur: 6 };
      for (const g of groupesMots([scene], font, () => '#ffffff')) {
        // 0,65 em par capitale : moyenne mesurée dans Poppins ExtraBold.
        const large = textes([g])[0].length * 0.65 * (font / 1.117) * g.echelle;
        expect(large).toBeLessThanOrEqual((SUB_STYLE.refHeight * 9 * 264) / (16 * 384) + 0.01);
      }
    }
  });
});

describe('calage sur la voix', () => {
  const debut = (mot) => groupes.flatMap((g) => g.mots).find((m) => m.text.startsWith(mot)).start;
  test('chaque mot s’allume à 0,15 s près de l’instant où on l’entend dans la vraie vidéo', () => {
    // Attaques lues sur le spectrogramme de la vidéo.
    for (const [mot, entendu] of [
      ['VINGT', 1.21],
      ['EUROS', 1.37],
      ['TRAVAILLES', 1.94],
      ['PAS', 2.23],
      ['APPELLE', 3.29],
      ['TON', 3.54],
      ['DIRECTEUR', 3.66],
      ['IL', 4.2],
      ["M'ATTEND", 4.3],
    ])
      expect(Math.abs(debut(mot) - entendu), mot).toBeLessThanOrEqual(0.15);
  });
  test('après une virgule, le mot suivant attend la reprise de la voix', () => {
    const tu = groupes[2].mots[0];
    expect(tu.start).toBeCloseTo(1.84);
    expect(groupes[1].end).toBeCloseTo(1.84);
  });
  test('un seul mot actif à la fois, sans trou dans une réplique', () => {
    for (const voixTest of [voix, undefined, [], [{ start: 0.9, end: 0.92 }]]) {
      const mots = minuterMots(decouperMots('Un deux trois, quatre !'), { start: 0.5, end: 4 }, voixTest);
      expect(mots[0].start).toBe(0.5);
      expect(mots.at(-1).end).toBe(4);
      mots.forEach((m, i) => {
        expect(m.end).toBeGreaterThan(m.start);
        if (i) expect(m.start).toBe(mots[i - 1].end);
      });
    }
  });
  test('les temps enregistrés à la main bornent les mots, et la deuxième scène part après la première', () => {
    const seule = { vid: 'RÉPLIQUE 1 — A : "Un deux."', dur: 6, timing: [{ start: 2, end: 3 }] };
    const [a, b] = groupesMots([seule, seule], 10, () => '#ffffff');
    expect([a.start, a.end, b.start, b.end]).toEqual([2, 3, 8, 9]);
    expect(groupeA([a, b], 2.5)).toBe(a);
    expect(groupeA([a, b], 3)).toBeUndefined();
  });
});

describe('couleur du personnage', () => {
  const planche = (...aplats) => aplats.flatMap(([n, r, v, b]) => Array(n).fill([r, v, b, 255]).flat());
  test('la teinte vient du personnage, pas du fond blanc ni du costume noir', () => {
    // Proportions de la planche de Jadito : fond, costume, peau verte, brassard jaune.
    expect(teintes(planche([600, 250, 250, 250], [250, 20, 20, 22], [120, 40, 150, 45], [10, 240, 220, 20]))[0]).toBeCloseTo(120, -1);
    expect(teintes(planche([600, 250, 250, 250], [400, 30, 30, 32]))).toEqual([]);
  });
  test('deux personnages de même teinte reçoivent deux couleurs : sinon on ne sait plus qui parle', () => {
    const [a, b, c] = couleursPersonnages([[25], [25, 210], []]);
    expect(b).toBe(couleurLisible(210));
    expect(new Set([a, b, c]).size).toBe(3);
  });
  test('toutes les teintes se lisent sur le contour noir et se distinguent du blanc des autres mots', () => {
    for (let h = 0; h < 360; h += 5) {
      const hex = couleurLisible(h);
      const l = luminance([1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255));
      expect((l + 0.05) / 0.05, hex).toBeGreaterThanOrEqual(6);
      expect(hex).not.toBe('#ffffff');
    }
    expect(COULEUR_HORS_CHAMP).toMatch(/^#[0-9a-f]{6}$/);
  });
  test('l’étiquette de la réplique désigne le personnage par son nom ou son étiquette, jamais au hasard', () => {
    const chars = [
      { name: 'Jadito', tag: 'LE VIGILE' },
      { name: 'Mielino', tag: 'LE PATRON' },
    ];
    expect(parlant('LE VIGILE', chars)).toBe(chars[0]);
    expect(parlant('MIELINO', chars)).toBe(chars[1]);
    expect(parlant('VOIX OFF', chars)).toBeUndefined();
    expect(parlant('', [{ name: 'A', tag: '' }])).toBeUndefined();
  });
});

describe('fichier incrusté', () => {
  const ass = buildAss(groupes, defaultMix);
  const lignes = ass.split('\n').filter((l) => l.startsWith('Dialogue'));
  test('une image par mot prononcé, colorée dans la couleur de celui qui parle', () => {
    expect(lignes).toHaveLength(13);
    // ASS écrit les couleurs en bleu, vert, rouge.
    expect(lignes[0]).toContain('\\c&H31F638&');
    expect(lignes.at(-1)).toContain('\\c&H31A1F6&');
    for (const l of lignes) expect(l.match(/\\c&H/g)).toHaveLength(1);
  });
  test('deux mots qui se suivent partagent le même instant : un écart ferait clignoter la ligne', () => {
    const bornes = lignes.map((l) => l.split(',').slice(1, 3));
    for (const i of [1, 2, 3, 4]) expect(bornes[i][0]).toBe(bornes[i - 1][1]);
  });
  test('une réplique ne peut pas commander l’incrustation', () => {
    const [g] = groupesMots([{ vid: 'RÉPLIQUE 1 — A : "{\\\\p1}pirate\\\\N"', dur: 4 }], 10, () => '#ffffff');
    const texte = buildAss([g], defaultMix).split(',,').at(-1);
    expect(texte.replace(/\{[^}]*\}/g, '')).not.toMatch(/[\\{}]/);
  });
  test('sans réplique, aucun fichier', () => {
    expect(buildAss([], defaultMix)).toBe('');
  });
  test('les scripts Mac et Windows incrustent ce fichier, ou le SRT en phrases entières', () => {
    for (const script of Object.values(montage(['01-scene.mp4']))) {
      expect(script).toContain('ass=sous-titres.ass:fontsdir=polices');
      expect(script).toMatch(/(test -s|if not exist) sous-titres\.ass/);
    }
    for (const script of Object.values(montage(['01-scene.mp4'], true, { ...defaultMix, mots: false }))) {
      expect(script).toContain('subtitles=sous-titres.srt');
      expect(script).not.toContain('sous-titres.ass');
    }
  });
});

test('un film réglé avant les mots animés s’ouvre encore, et une couleur invalide n’atteint pas le montage', () => {
  const { mots, ...ancien } = defaultMix;
  expect(mots).toBe(true);
  expect(checkedMix(ancien).mots).toBe(true);
  expect(checkedMix(ancien).couper).toBe(true);
  expect(checkedMix({ ...ancien, couper: false }).couper).toBe(false);
  expect(() => checkedMix({ ...ancien, couper: 'non' })).toThrow('Réglages');
  expect(checkedMix({ ...defaultMix, couleurs: { JADITO: '#12ab3f' } }).couleurs).toEqual({ JADITO: '#12ab3f' });
  for (const couleurs of [{ A: 'red' }, { A: '#fff' }, ['#ffffff'], null, { A: 3 }])
    expect(() => checkedMix({ ...defaultMix, couleurs })).toThrow('Réglages');
});

test('grouperMots garde tous les mots, dans l’ordre', () => {
  const mots = Array.from({ length: 11 }, (_, i) => ({ text: `MOT${i}`, start: i, end: i + 1 }));
  expect(grouperMots(mots, 14).flat()).toEqual(mots);
});
