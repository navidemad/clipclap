/* Sous-titres mot par mot : découpage, calage, couleur du personnage et fichier incrusté dans le film. */
import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, test } from 'vitest';
import PhonePreview from '../src/components/PhonePreview.svelte';
import { buildAss } from '../src/lib/ass';
import {
  COULEUR_HORS_CHAMP,
  couleurFiche,
  couleurLisible,
  couleursDuFilm,
  couleursPersonnages,
  ECART_PERCU,
  ecartPercu,
  luminance,
  NUANCES,
  teintes,
} from '../src/lib/couleurs';
import { checkedMix, defaultMix, fontChoices, margeScene, styleRepris, styleSousTitres } from '../src/lib/mix';
import { montage, SUB_STYLE } from '../src/lib/montage';
import { decouperMots, groupeA, grouperMots, groupesMots, minuterMots } from '../src/lib/motsSousTitres';
import { parlant, subtitleCues } from '../src/lib/parse';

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
  const fiche = (identite, couleur, genre, planche = []) => ({ identite, couleur, genre, planche });
  const distinctes = (couleurs) => couleurs.every((a, i) => couleurs.slice(i + 1).every((b) => ecartPercu(a, b) >= ECART_PERCU));
  test('l’écart perçu confond jaune et orange, corail et rouge, mais pas citron et fraise', () => {
    // Couleurs relevées dans un vrai film où l'on ne savait plus qui parlait
    expect(ecartPercu('#e8c55a', '#e08c35')).toBeLessThan(ECART_PERCU);
    expect(ecartPercu('#d06a55', '#b8323f')).toBeLessThan(ECART_PERCU);
    expect(ecartPercu('#f7e043', '#d62839')).toBeGreaterThan(ECART_PERCU);
    expect(ecartPercu('#000000', '#ffffff')).toBeCloseTo(1, 2);
  });
  test('deux personnages bien distincts gardent la couleur donnée par l’IA, même s’ils ont le même genre', () => {
    const couleurs = couleursDuFilm([fiche('CITRON', '#f7e043', 'homme'), fiche('BROCOLI', '#2f7d32', 'homme')]);
    expect(couleurs).toEqual([couleurFiche('#f7e043'), couleurFiche('#2f7d32')]);
  });
  test('un homme et une femme trop proches passent au bleu et au rosé, les autres gardent leur couleur', () => {
    const couleurs = couleursDuFilm([
      fiche('TINO', '#e8c55a', 'homme'),
      fiche('LULU', '#e08c35', 'femme'),
      fiche('KIWI', '#2f7d32', 'homme'),
    ]);
    expect(couleurs).toEqual([NUANCES.homme[0], NUANCES.femme[0], couleurFiche('#2f7d32')]);
  });
  test('deux hommes puis deux femmes trop proches reçoivent des nuances distinctes de leur famille', () => {
    const [tino, brando, lulu, flamba] = couleursDuFilm([
      fiche('TINO', '#e8c55a', 'homme'),
      fiche('BRANDO', '#e08c35', 'homme'),
      fiche('LULU', '#d06a55', 'femme'),
      fiche('FLAMBA', '#b8323f', 'femme'),
    ]);
    expect(NUANCES.homme).toEqual(expect.arrayContaining([tino, brando]));
    expect(NUANCES.femme).toEqual(expect.arrayContaining([lulu, flamba]));
    expect(distinctes([tino, brando, lulu, flamba])).toBe(true);
  });
  test('un personnage de genre inconnu reçoit une couleur neutre, ni bleue ni rosée', () => {
    const [inconnu, femme] = couleursDuFilm([fiche('X', '#d06a55'), fiche('LULU', '#b8323f', 'femme')]);
    expect(NUANCES.neutre).toContain(inconnu);
    expect(NUANCES.femme).toContain(femme);
  });
  test('une nuance de remplacement évite les personnages qui gardent leur couleur', () => {
    // La myrtille est déjà bleue : le premier bleu désignerait deux personnages
    const couleurs = couleursDuFilm([
      fiche('MYRTILLE', '#2f8fff', 'femme'),
      fiche('TINO', '#e8c55a', 'homme'),
      fiche('BRANDO', '#e08c35', 'homme'),
    ]);
    expect(couleurs[0]).toBe(couleurFiche('#2f8fff'));
    expect(distinctes(couleurs)).toBe(true);
  });
  test('cinq hommes de la même couleur restent distincts, même quand les bleus sont épuisés', () => {
    const couleurs = couleursDuFilm(['A', 'B', 'C', 'D', 'E'].map((n) => fiche(n, '#e08c35', 'homme')));
    expect(couleurs.slice(0, 3)).toEqual(NUANCES.homme);
    expect(distinctes(couleurs)).toBe(true);
  });
  test('un personnage garde sa couleur entre ses tenues AVANT et APRÈS : c’est la même voix', () => {
    const couleurs = couleursDuFilm([
      fiche('LINA', '#d62839', 'femme'),
      fiche('LINA', '#d62839', 'femme'),
      fiche('KIWI', '#2f7d32', 'homme'),
    ]);
    expect(couleurs.slice(0, 2)).toEqual([couleurFiche('#d62839'), couleurFiche('#d62839')]);
  });
  test('un personnage blanc ou gris prend la teinte de sa planche, sinon celle de sa famille', () => {
    // Le mot prononcé ne se distinguerait plus des autres mots, blancs
    expect(couleurFiche('#f2f0ea')).toBeUndefined();
    const kiwi = fiche('KIWI', '#2f7d32', 'homme');
    expect(couleursDuFilm([fiche('AIL', '#f2f0ea', 'homme', [25]), kiwi])[0]).toBe(couleurLisible(25));
    expect(couleursDuFilm([fiche('AIL', '#f2f0ea', 'homme'), kiwi])[0]).toBe(NUANCES.homme[0]);
  });
  test('un film écrit avant les couleurs de l’IA garde exactement celles de ses planches', () => {
    // Genre connu et teintes proches : le film déjà monté ne change pas de couleurs pour autant
    const planches = [[48], [25, 210], []];
    expect(couleursDuFilm(planches.map((p, i) => fiche(`P${i}`, undefined, 'homme', p)))).toEqual(couleursPersonnages(planches));
  });
  test('toute couleur donnée par l’IA et toute nuance se lisent sur le contour noir et se distinguent du blanc', () => {
    const couleurs = Object.values(NUANCES).flat();
    for (const a of ['00', '40', '80', 'c0', 'ff'])
      for (const b of ['00', '40', '80', 'c0', 'ff'])
        for (const c of ['00', '40', '80', 'c0', 'ff']) couleurs.push(couleurFiche(`#${a}${b}${c}`));
    for (const hex of couleurs.filter(Boolean)) {
      const l = luminance([1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255));
      expect((l + 0.05) / 0.05, hex).toBeGreaterThanOrEqual(6);
      expect(ecartPercu(hex, '#ffffff'), hex).toBeGreaterThan(0.12);
    }
    for (const famille of Object.values(NUANCES)) expect(distinctes(famille)).toBe(true);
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
  test('les scripts Mac et Windows incrustent ce fichier', () => {
    for (const script of Object.values(montage(['01-scene.mp4']))) {
      expect(script).toContain('ass=sous-titres.ass:fontsdir=polices');
      expect(script).toMatch(/(test -s|if not exist) sous-titres\.ass/);
    }
  });
});

describe('position propre à une scène', () => {
  // Scènes 3 et 7 du film : leur rang dans la liste (0 et 1) n'est pas leur numéro.
  const scenes = [3, 7].map((n) => ({ n, vid: `RÉPLIQUE 1 — A : "Bonjour toi, scène ${n}"`, dur: 4 }));
  const numeros = scenes.map((s) => s.n);
  const marges = (ass) => [...ass.matchAll(/^Dialogue: .*?,Mots,,0,0,(\d+),,/gm)].map((m) => Number(m[1]));
  const mix = checkedMix({ ...defaultMix, positions: { 7: 120 } });
  test('mot par mot, seule la scène choisie monte ; l’autre garde la position du film', () => {
    const mots = groupesMots(scenes, mix.font, () => '#ffffff');
    const lues = marges(buildAss(mots, mix, numeros));
    const attendues = mots.flatMap((g) => g.mots.map(() => (g.scene === 1 ? Math.round((120 * 1280) / 288) : 0)));
    expect(lues).toEqual(attendues);
    expect(new Set(lues).size).toBe(2);
  });
  test('chaque réplique prévue apparaît dans le film, même sans voix repérée ni aucun mot à prononcer', () => {
    // Une transcription absente ou en échec ne donne aucun temps : le SRT aurait le texte, et l’image rien.
    const muettes = [
      { n: 1, vid: 'RÉPLIQUE 1 — A : "Bonjour toi"', dur: 4 },
      { n: 2, vid: 'RÉPLIQUE 1 — A : "…"', dur: 4, voix: [] },
      { n: 3, vid: 'RÉPLIQUE 1 — A : "Au revoir"', dur: 4, timing: [] },
    ];
    const ass = buildAss(
      groupesMots(muettes, defaultMix.font, () => '#ffffff'),
      defaultMix,
      [1, 2, 3],
    );
    for (const mot of ['BONJOUR', '…', 'REVOIR']) expect(ass).toContain(mot);
  });
  test('« Comme le film » suit la position du film quand elle change ensuite', () => {
    expect([3, 7].map((n) => margeScene({ ...mix, marginV: 85 }, n))).toEqual([85, 120]);
  });
  test('le résumé nomme les scènes à part, et le film suivant ne reprend pas des positions liées à d’autres images', () => {
    expect(styleSousTitres(mix)).toMatch(/Position Standard, sauf scène 7$/);
    expect(styleSousTitres({ ...mix, positions: { 2: 60, 5: 60, 7: 120 } })).toMatch(/sauf scènes 2, 5 et 7$/);
    expect(styleRepris(mix)).not.toHaveProperty('positions');
  });
  test('une position inconnue n’atteint pas le montage, et une liste vide ne change pas le format des sous-titres', () => {
    for (const positions of [{ 7: 71 }, { 7: '120' }, { film: 120 }, [120], null])
      expect(() => checkedMix({ ...defaultMix, positions })).toThrow('Réglages');
    expect(checkedMix({ ...defaultMix, positions: {} })).not.toHaveProperty('positions');
  });
});

test('un film réglé en jaune, en phrases entières ou en petit s’ouvre et prend la présentation retenue', () => {
  const ancien = { font: 9, marginV: 85, outline: 1, yellow: true, mots: false };
  expect(checkedMix(ancien)).toEqual({ font: 10, marginV: 85, outline: 1, couper: true });
  const groupes = groupesMots([{ vid: 'RÉPLIQUE 1 — A : "Bonjour toi"', dur: 4 }], 10, () => '#20f030');
  const ass = buildAss(groupes, checkedMix(ancien));
  expect(ass).toMatch(/^Style: Mots,[^,]+,[^,]+,&H00FFFFFF,/m);
  expect(ass).toMatch(/^Dialogue: .*BONJOUR/m);
  expect(styleRepris(ancien)).not.toHaveProperty('yellow');
  expect(fontChoices.map(([taille]) => taille)).not.toContain(9);
});

test('la coupe et les couleurs d’un ancien film sont contrôlées avant le montage', () => {
  expect(checkedMix({ ...defaultMix, couper: undefined }).couper).toBe(true);
  expect(checkedMix({ ...defaultMix, couper: false }).couper).toBe(false);
  expect(() => checkedMix({ ...defaultMix, couper: 'non' })).toThrow('Réglages');
  expect(checkedMix({ ...defaultMix, couleurs: { JADITO: '#12ab3f' } }).couleurs).toEqual({ JADITO: '#12ab3f' });
  for (const couleurs of [{ A: 'red' }, { A: '#fff' }, ['#ffffff'], null, { A: 3 }])
    expect(() => checkedMix({ ...defaultMix, couleurs })).toThrow('Réglages');
});

test('grouperMots garde tous les mots, dans l’ordre', () => {
  const mots = Array.from({ length: 11 }, (_, i) => ({ text: `MOT${i}`, start: i, end: i + 1 }));
  expect(grouperMots(mots, 14).flat()).toEqual(mots);
});

describe('réplique dite très vite', () => {
  const texte = 'et… non. la sais non. patineuse';
  // Trois phrases pour trois passages courts : le partage repoussait des mots au bout du son.
  const serres = [
    { start: 0.3, end: 0.88 },
    { start: 1.28, end: 1.72 },
    { start: 2.58, end: 2.89 },
  ];
  test('chaque mot garde un instant à lui : sans durée, il ne s’affiche ni dans l’aperçu ni dans le film', () => {
    const mots = minuterMots(decouperMots(texte), { start: 0.2, end: 3.1 }, serres);
    expect(mots.map((m) => m.text)).toEqual(['ET…', 'NON.', 'LA', 'SAIS', 'NON.', 'PATINEUSE']);
    for (const m of mots) expect(m.end - m.start).toBeGreaterThan(0.02);
  });
  test('deux mots au même instant ne font pas planter l’aperçu du film', () => {
    const mot = (text) => ({ text, start: 1, end: 1 });
    const groupe = { start: 1, end: 2, mots: [mot('LA'), mot('SAIS')], couleur: '#fff', scene: 0, echelle: 1 };
    const app = mount(PhonePreview, { target: document.body, props: { groupe, temps: 1 } });
    flushSync();
    expect(document.body.textContent).toContain('SAIS');
    unmount(app);
  });
});
