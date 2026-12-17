/* Contrat entre le metaprompt et le lecteur de package (src/lib/parse.ts).
   Le Studio génère planches, images et vidéos à partir de ce que parse.js comprend du package :
   si le contrat casse, la production part sans planche, ou Claude reçoit des SUITE en boucle. */
import { describe, expect, test } from 'vitest';
import { fixture, parse, read } from './load.js';

const { parsePackage, mdToHtml, packageComplete, previewPackage } = parse;
const parseMd = (md) => parsePackage(mdToHtml(md));

describe('package conforme au gabarit du metaprompt', () => {
  const p = parseMd(fixture('conforme'));

  test('chaque personnage donne une planche à générer', () => {
    // Sans planche, les images de départ partent dans ChatGPT sans référence : personnages incohérents d'une scène à l'autre
    expect(p.chars.map((c) => c.name)).toEqual(['MAËLLE', 'INÈS']);
    expect(p.chars.every((c) => c.sheet.startsWith('Une planche de référence'))).toBe(true);
  });

  test('chaque scène a son prompt image et son prompt vidéo, avec sa durée', () => {
    expect(p.scenes.map((s) => [s.n, s.dur, !!s.img, !!s.vid])).toEqual([
      [1, 6, true, true],
      [2, 6, true, true],
      [3, 10, true, true],
    ]);
  });

  test('est complet sans section « UN SEUL BLOC », que le metaprompt ne définit pas', () => {
    // L'ancien contrôle exigeait ce bloc : generate() renvoyait alors SUITE jusqu'à 6 fois sur un package fini
    expect(p.bloc).toBeNull();
    expect(p.end).toBe(true);
    expect(packageComplete(p)).toBe(true);
  });
});

test('une fiche personnage sans le titre « PERSONNAGES DE RÉFÉRENCE » donne quand même sa planche', () => {
  // Claude oublie parfois le titre de section : la ligne PLANCHE DE RÉFÉRENCE suffit à reconnaître la fiche
  const p = parseMd(fixture('sans-titre-personnages'));
  expect(p.chars.map((c) => c.name)).toEqual(['MAËLLE', 'INÈS']);
  expect(p.others.map((o) => o.title)).not.toContain('MAËLLE — Framboise, la mariée trahie, adulte, femme');
});

test('la miniature, qui suit toutes les scènes, suffit à dire que le package est fini', () => {
  // Packages écrits avec un metaprompt personnalisé (Réglages) qui ne connaît pas [FIN DU PACKAGE]
  const p = parseMd(fixture('sans-titre-personnages'));
  expect(p.end).toBe(false);
  expect(packageComplete(p)).toBe(true);
});

describe('réponse coupée puis SUITE', () => {
  const part1 = mdToHtml(fixture('coupe-partie1'));
  const part2 = mdToHtml(fixture('coupe-partie2'));

  test("la partie coupée n'est pas complète, pour que le Studio écrive SUITE", () => {
    // Sinon on importe un film sans la vidéo de la scène 2 ni les scènes suivantes
    expect(packageComplete(parsePackage(part1))).toBe(false);
  });

  test('après SUITE, la scène reprise remplace la version coupée au lieu de la doubler', () => {
    // generate() colle les réponses bout à bout et le metaprompt fait reprendre au début de la scène interrompue
    const p = parsePackage(`${part1}\n${part2}`);
    expect(p.scenes.map((s) => s.n)).toEqual([1, 2, 3]);
    expect(p.scenes[1].vid).toContain("Je n'ai rien vu");
    expect(packageComplete(p)).toBe(true);
  });
});

test("un package qui annonce 3 scènes mais n'en livre que 2 n'est pas complet", () => {
  const md = fixture('conforme');
  const p = parseMd(md.slice(0, md.indexOf('## SCÈNE 3')) + md.slice(md.indexOf('## 📊 SCRIPT COMPLET')));
  expect(p.scenes.length).toBe(2);
  expect(packageComplete(p)).toBe(false);
});

test('un trou dans la numérotation des scènes rend le package incomplet', () => {
  const md = fixture('conforme').replace('Scènes : 3 —', 'Scènes :').replace('## SCÈNE 2 — 🕵️ Le Témoin', '## SCÈNE 4 — 🕵️ Le Témoin');
  expect(packageComplete(parseMd(md))).toBe(false);
});

describe('le metaprompt et le Studio parlent le même format', () => {
  const metaprompt = read('src/public/metaprompt.txt');

  test('le gabarit « TITRES DU PACKAGE » du metaprompt, une fois rempli, est lu comme un package complet', () => {
    // Si quelqu'un renomme un titre dans le metaprompt, ce test casse avant que la production ne casse
    const start = metaprompt.indexOf('## 🧩 TITRES DU PACKAGE');
    expect(start).toBeGreaterThan(-1);
    const tpl = metaprompt.slice(start).split('```')[1];
    const filled = tpl
      .split('\n')
      .map((l) => {
        if (/^\(.*Moment :/.test(l)) return '🎭 Planches à joindre : X\n```\nMoment : X pleure.\n```';
        if (/^\(.*boîte de copie/.test(l)) return '```\nprompt\n```';
        if (/^\(/.test(l)) return '';
        return l
          .replace('[N]', '1')
          .replace('[6 / 10 / 15] secondes', '6 secondes')
          .replace(/\[(?!FIN DU PACKAGE)[^\]]*\]/g, 'X');
      })
      .join('\n');
    const p = parseMd(filled);
    expect(p.chars.length).toBe(1);
    expect(p.chars[0].sheet).toBe('prompt');
    expect(p.scenes.map((s) => [s.n, s.dur, s.img, s.vid])).toEqual([[1, 6, 'prompt', 'prompt']]);
    const mini = p.others.find((o) => /MINIATURE/.test(o.title));
    expect(mini?.prompts).toEqual(['Moment : X pleure.']);
    expect(parse.thumbnailFields(p, mini.prompts[0], []).useModel).toBe(true);
    expect(packageComplete(p)).toBe(true);
  });

  test('le message de génération demande les repères dont dépend le contrôle de fin', () => {
    const create = read('src/lib/draft.svelte.ts');
    const gen = create.slice(create.indexOf('const GEN_MSG'), create.indexOf('const SUITE_MSG'));
    expect(gen).toContain('PERSONNAGES DE RÉFÉRENCE');
    expect(gen).toContain('[FIN DU PACKAGE]');
    expect(gen).not.toContain('UN SEUL BLOC');
  });
});

describe('aperçu avant import', () => {
  // L'utilisateur voit ce qui va être importé avant que rien ne soit enregistré, et la raison d'un refus
  test('package conforme : titre, scènes et personnages, complet', () => {
    const pv = previewPackage(read('test/fixtures/conforme.md'));
    expect(pv.ok).toBe(true);
    if (!pv.ok) return;
    expect(pv.pkg.scenes.length).toBeGreaterThan(0);
    expect(pv.pkg.chars.map((c) => c.name).length).toBeGreaterThan(0);
    expect(pv.complete).toBe(true);
    expect(pv.missing).toEqual([]);
  });
  test('package coupé : signalé incomplet, avec ce qui manque', () => {
    const md = read('test/fixtures/conforme.md');
    const cut = md.slice(0, md.lastIndexOf('SCÈNE'));
    const pv = previewPackage(cut);
    expect(pv.ok && pv.complete).toBe(false);
  });
  test('texte sans package : refus expliqué, rien de parsé', () => {
    const pv = previewPackage('Bonjour, voici mes notes de la semaine.');
    expect(pv.ok).toBe(false);
    if (!pv.ok) expect(pv.error).toMatch(/scénario.*Copie toute la page/);
  });
});

test('SUITE après la miniature garde la reprise active jusqu’au dernier message', () => {
  const md = fixture('miniature-coupee');
  expect(packageComplete(parseMd(md))).toBe(false);
  expect(packageComplete(parseMd(md + '\n## PROPOSITION\nUne variante ?\n[FIN DU PACKAGE]'))).toBe(true);
});

test('une liste de pistes suivie d’un package prématuré ne doit pas servir de choix à valider', () => {
  const pistes = fixture('idee');
  expect(parse.parseConcepts(pistes)).toHaveLength(3);
  expect(parse.parseConcepts(pistes + '\n' + fixture('conforme'))).toEqual([]);
});

test('la mémoire de série ne change ni le nombre de scènes attendu ni les prompts du film', () => {
  const p = parseMd(fixture('serie'));
  expect(p.serie).toMatchObject({ nom: 'Les patins', episode: 4, secrets: 'Zoé ignore qui a payé.' });
  expect(parse.expectedScenes(p)).toBe(1);
  expect(packageComplete(p)).toBe(true);
  expect(p.scenes[0].vid).not.toContain('Zoé ignore');
});
test('le bruitage remplace le bloc audio générique sans faire parler une scène muette', () => {
  const vid = parseMd(fixture('realisation')).scenes[1].vid;
  expect(parse.lireSon(vid)).toEqual({ lieu: 'patinoire vide', effet: 'lame à la réception', pause: 'avant la rotation' });
  const grok = parse.sonPourGrok(vid + '\nAUDIO: NO sound effects.\nNEGATIVE: no text.');
  expect(parse.reglerSon(vid + '\nAUDIO: NO sound effects.', parse.lireSon(vid))).not.toContain('NO sound effects');
  expect(grok).toContain('lame à la réception');
  expect(grok).not.toContain('NO sound effects');
  expect(grok).toContain('NEGATIVE');
  expect(parse.direction(grok).silent).toBe(true);
  expect(parse.sonPourGrok('AUDIO: voices only')).toBe('AUDIO: voices only');
});

test('les phases couvrent un seul clip entier sans trou, chevauchement ni ordre inversé', () => {
  const scene = parseMd(fixture('realisation')).scenes[1];
  for (const duree of [6, 10, 15]) {
    const vid = scene.vid.split('PHASE :')[0] + 'PHASE : 0-1 s | élan\nPHASE : 1–3.5 s | pivot\nPHASE : 3,5–' + duree + ' s | freinage';
    const lire = (v) => parse.mouvements([{ ...scene, vid: v, dur: duree }])[0];
    expect(lire(vid).phases).toHaveLength(3);
    for (const v of [
      vid.replace('0-1', '1-1'),
      vid.replace('1–3', '2–3'),
      vid.replace('1–3', '0–3'),
      vid.replace('1–3.5', '1–0'),
      vid.replace('3,5–' + duree, '3,5–5'),
      vid.replace('3,5–' + duree, '3,5–16'),
    ]) {
      expect(lire(v).erreur).toBeTruthy();
      expect(lire(v).phases).toEqual([]);
    }
  }
});
test('le raccord suit le personnage dans le montage, jamais un homonyme partiel, une ellipse ou un autre lieu', () => {
  const [autre, saut, suite] = parseMd(fixture('realisation')).scenes;
  const fin = { ...suite, n: 45 };
  expect(parse.mouvements([saut, fin])[1].source).toBe(2);
  for (const scenes of [
    [saut, autre, fin],
    [saut, { ...fin, cont: 'NOUVEAU DÉCOR' }],
    [saut, { ...fin, refs: 'Lina Rose' }],
    [saut, { ...fin, refs: 'Lina, Lina' }],
    [saut, { ...fin, refs: 'Rose', vid: fin.vid.replace('LINA', 'ROSE') }],
  ]) {
    expect(parse.mouvements(scenes).at(-1).erreur).toBeTruthy();
    expect(parse.mouvements(scenes).at(-1).source).toBeUndefined();
  }
  expect(
    parse.mouvements([{ ...saut, vid: 'RÉALISATION : ACTION MUETTE\n0–3 s élan, 3–10 s saut et réception.' }])[0].erreur,
  ).toBeUndefined();
});
test('un duo partage une chronologie et garde ses propres appuis même si les partenaires changent de place', () => {
  const [, saut, suite] = parseMd(fixture('realisation')).scenes;
  const plans = parse.mouvements([
    { ...saut, refs: 'Lina, Noé', vid: saut.vid + '\nPOSTURE : NOÉ | pieds joints | appui gauche' },
    { ...suite, refs: 'Noé, Lina', vid: 'POSTURE : NOÉ | SUITE | recul\n' + suite.vid },
  ]);
  expect(plans[0].phases).toHaveLength(5);
  expect(plans[1].postures.map((p) => p.debut)).toEqual(['appui gauche', 'glisse sur le pied droit, bras écartés vers le jury']);
});
