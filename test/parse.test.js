/* Contrat entre le metaprompt et le lecteur de package (src/lib/parse.ts).
   Le Studio génère planches, images et vidéos à partir de ce que parse.js comprend du package :
   si le contrat casse, la production part sans planche, ou Claude reçoit des SUITE en boucle. */
import { describe, expect, test } from 'vitest';
import { episodeSuivant } from '../src/lib/serie';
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

describe('nom affiché d’un personnage', () => {
  // Le scénario écrit les noms en capitales. Le créateur les relit partout : planche, scène, sous-titres.
  test.each([
    ['MARIE-ANTOINETTE DE LA ROCHEFOUCAULD', 'Marie-Antoinette de La Rochefoucauld'],
    ['LE ROI DES FRAISES', 'Le Roi des Fraises'],
    ['TONTON DU MARCHÉ', 'Tonton du Marché'],
    ['JEANNE D’ARC', 'Jeanne d’Arc'],
    ["JEANNE D'ARC", "Jeanne d'Arc"],
  ])('%s garde sa particule en minuscules', (brut, attendu) => {
    expect(parse.cap(brut)).toBe(attendu);
  });
  test.each([
    ['DÉDÉ', 'Dédé'],
    ['DUDULE DESNOS', 'Dudule Desnos'],
    ['DE FUNÈS', 'De Funès'],
    ['D’ARTAGNAN', 'D’Artagnan'],
    ['L’ONCLE JO', 'L’Oncle Jo'],
  ])('%s garde ses majuscules : ce n’est pas une particule au milieu du nom', (brut, attendu) => {
    expect(parse.cap(brut)).toBe(attendu);
  });
});

test('le scénario « pire cas » de l’aperçu reste un vrai scénario complet', () => {
  // S’il cessait d’être lisible, l’aperçu ne montrerait plus rien et l’on croirait que l’interface tient.
  const p = parseMd(fixture('pire-cas'));
  expect(packageComplete(p)).toBe(true);
  expect(p.chars.map((c) => parse.cap(c.name))).toEqual(['Marie-Antoinette de La Rochefoucauld', 'Jo', 'Marie-Antoine']);
  expect(p.scenes).toHaveLength(12);
  expect(p.scenes.every((s) => s.img && s.vid)).toBe(true);
});

test('sans le titre de section, le premier personnage garde ses lignes écrites avant sa planche', () => {
  // La fiche n'est reconnue qu'à sa planche : la voix et l'étiquette, écrites au-dessus, se perdaient pour le
  // premier personnage. La vidéo ne savait plus qui parle ni avec quelle voix
  const md = fixture('sans-titre-personnages').replace(
    '🏷️ Étiquette Grok : LA FEMME AU GILET NOIR',
    '$&\nInterprétation : retient ses larmes\nUnivers du personnage : un verger\n🔗 Lien avec le héros : héroïne',
  );
  const [avecTitre] = parseMd(md.replace('## MAËLLE', '## 👤 PERSONNAGES DE RÉFÉRENCE\n\n## MAËLLE')).chars;
  const [sansTitre, suivant] = parseMd(md).chars;
  expect(sansTitre).toEqual(avecTitre);
  expect(sansTitre).toMatchObject({
    voice: 'voix adulte femme, timbre chaud, débit rapide',
    tag: 'LA FEMME AU GILET NOIR',
    jeu: 'retient ses larmes',
    univers: 'un verger',
    lines: ['🔗 Lien avec le héros : héroïne'],
  });
  expect(suivant.tag).toBe("LA FEMME À L'ÉCHARPE JAUNE");
});

test('l’étiquette d’un personnage est lue sous son nom actuel et sous l’ancien nom « Étiquette Grok »', () => {
  // Sans étiquette, les répliques et le prompt Higgsfield ne savent plus quel personnage parle.
  // Les packages déjà écrits gardent l'ancien nom : les relire ne doit rien perdre.
  const etiquettes = ['LA FEMME AU GILET NOIR', "LA FEMME À L'ÉCHARPE JAUNE"];
  const actuel = fixture('conforme');
  const ancien = actuel.replaceAll('Étiquette vidéo :', 'Étiquette Grok :');
  expect(ancien).not.toBe(actuel);
  for (const md of [actuel, ancien]) expect(parseMd(md).chars.map((c) => c.tag)).toEqual(etiquettes);
});

test('la couleur et le genre de chaque fiche sont lus : sans eux, les sous-titres ne distinguent plus deux personnages proches', () => {
  const { chars } = parseMd(fixture('couleurs'));
  expect(chars.map((c) => [c.name, c.couleur, parse.genreDe(c)])).toEqual([
    ['TINO', '#e8c55a', 'homme'],
    ['MONSIEUR BRANDO', '#e08c35', 'homme'],
    ['MAMIE LULU', '#d06a55', 'femme'],
    ['MADAME FLAMBA', '#b8323f', 'femme'],
  ]);
  // L'IA met parfois la ligne en gras ou nomme la couleur avant son code
  const variante = fixture('couleurs').replace('Couleur dominante : #E8C55A', '**Couleur dominante :** jaune citron (`#E8C55A`)');
  expect(parseMd(variante).chars[0].couleur).toBe('#e8c55a');
  // L'épisode suivant la reçoit : un personnage qui revient garde sa couleur
  expect(episodeSuivant(parseMd(fixture('couleurs'))).personnages).toContain('Couleur dominante : #e8c55a');
  // Un film écrit avant cette ligne s'ouvre toujours, et un code illisible ne devient pas une couleur
  expect(parseMd(fixture('conforme')).chars.map((c) => c.couleur)).toEqual([undefined, undefined]);
  expect(parseMd(fixture('couleurs').replace('#E8C55A', 'jaune')).chars[0].couleur).toBeUndefined();
});

test('l’épisode suivant reçoit la question du cliffhanger, même quand les fils ouverts sont remplis', () => {
  // Le public revient pour cette réponse : sans la question dans la bible, l'IA écrit une suite qui l'ignore
  const film = (ligne) => episodeSuivant(parseMd(fixture('serie').replace('Signature :', `Cliffhanger : ${ligne}\nSignature :`)));
  const suite = film('Oui, Zoé va-t-elle ouvrir la lettre devant sa sœur ?');
  expect(suite.fin).toContain('Question laissée au spectateur : Zoé va-t-elle ouvrir la lettre devant sa sœur ?');
  expect(suite.questions).toBe('Qui a signé la lettre ?');
  // Une fin fermée ne doit pas faire répondre l'IA à une question qui n'existe pas
  expect(film('Non').fin).not.toContain('Question laissée');
  // « Nono » n'est pas « Non » et « Ouissem » n'est pas « Oui »
  expect(film('Nono part-il ?').fin).toContain('spectateur : Nono part-il ?');
  expect(film('Ouissem part-il ?').fin).toContain('spectateur : Ouissem part-il ?');
});

test('le genre vient de la fin du titre, puis de la voix, puis de l’étiquette, et reste inconnu dans le doute', () => {
  const genre = (desc, voice = '', tag = '') => parse.genreDe({ desc, voice, tag });
  // « femme de ménage » est un métier cité dans le rôle, pas le genre du personnage
  expect(genre('Kiwi, le fils de la femme de ménage, adulte, homme')).toBe('homme');
  expect(genre('Kiwi, le voisin', 'voix adulte homme, grave')).toBe('homme');
  expect(genre('Fraise', '', 'LA FILLE AU BONNET')).toBe('femme');
  expect(genre('Kiwi, le voisin', 'voix claire', 'LE VIGILE')).toBeUndefined();
  expect(genre('Kiwi, homme ou femme')).toBeUndefined();
});

test('le metaprompt demande la couleur sous la forme que le Studio lit', () => {
  const [ligne] = read('src/public/metaprompt.txt').match(/^Couleur dominante : #RRGGBB.*$/m);
  const md = fixture('couleurs').replace('Couleur dominante : #E8C55A', ligne.replace('#RRGGBB', '#12AB3F'));
  expect(parseMd(md).chars[0].couleur).toBe('#12ab3f');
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
  const p = parseMd(md.slice(0, md.indexOf('## SCÈNE 3')) + md.slice(md.indexOf('## 🖼️ MINIATURE')));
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

  // Une idée d’affiche mêlée au moment serait renvoyée à chaque épisode et redessinerait toute la série.
  test('le bloc de la miniature donne le moment et l’idée d’affiche, et un ancien bloc reste lu', () => {
    const p = parseMd(read('test/fixtures/miniature.md'));
    const lire = (prompt) => parse.thumbnailFields(p, prompt, []).options;
    expect(lire('Moment : Léa recule,\nterrifiée.\nAffiche : Main géante. Lettres en cheveux tressés.')).toMatchObject({
      moment: 'Léa recule,\nterrifiée.',
      idee: 'Main géante. Lettres en cheveux tressés.',
    });
    expect(lire('Moment : Léa recule.')).toMatchObject({ title: 'La clé oubliée', moment: 'Léa recule.' });
    expect(lire('Moment : Léa recule.')).not.toHaveProperty('idee');
  });

  // Chaque idée coûte une génération : une quatrième ne part pas, et deux idées collées donneraient une affiche confuse.
  test('le premier épisode donne trois idées d’affiche séparées, jamais plus', () => {
    const p = parseMd(read('test/fixtures/miniature.md'));
    const { idees, options } = parse.thumbnailFields(
      p,
      'Moment : Léa recule.\nAffiche 1 : Main géante.\nAffiche 2 : Serrure\nqui pleure.\nAffiche 3 : Pluie de clés.\nAffiche 4 : De trop.',
      [],
    );
    expect(idees).toEqual(['Main géante.', 'Serrure\nqui pleure.', 'Pluie de clés.']);
    expect(options).toMatchObject({ moment: 'Léa recule.', idee: 'Main géante.' });
    expect(parse.thumbnailFields(p, 'Moment : Léa recule.', []).idees).toEqual([]);
  });

  // Le titre de l’histoire change à chaque épisode : écrit sur l’affiche, il empêcherait de reconnaître la série.
  test('l’affiche porte le nom de la série, et le titre de l’histoire seulement sans série', () => {
    const titre = (meta) =>
      parse.thumbnailFields(parseMd(read('test/fixtures/miniature.md').replace('Parties : Partie 2 sur 3', meta)), '', []).options.title;
    expect(titre('Parties : STANDALONE\nSérie : La mèche miracle\nÉpisode : 1')).toBe('La mèche miracle');
    expect(titre('Parties : STANDALONE')).toBe('La clé oubliée');
  });

  test('l’affiche porte le numéro le plus avancé quand le scénario en donne deux', () => {
    const numero = (meta) =>
      parse.thumbnailFields(parseMd(read('test/fixtures/miniature.md').replace('Parties : Partie 2 sur 3', meta)), '', []).options.part;
    expect(numero('Parties : Partie 2 sur 3\nÉpisode : 1')).toBe('2');
    expect(numero('Parties : STANDALONE\nÉpisode : 4')).toBe('4');
    expect(numero('Parties : STANDALONE')).toBe('');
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

test('chaque concept garde tout son texte à côté de son bouton, sans rien perdre de la réponse', () => {
  const texte =
    'Le héros cache un mensonge.\n\n## Concept 1 — A\nUn.\n## Concept 2 — B\nDeux.\n\nSuite.\n**Piste 3 : C**\nTrois.\n\nMon choix : B.';
  const { avant, concepts } = parse.decouperConcepts(texte);
  expect(avant).toBe('Le héros cache un mensonge.');
  expect(concepts.map((c) => [c.n, c.title])).toEqual([
    [1, 'A'],
    [2, 'B'],
    [3, 'C'],
  ]);
  expect(concepts[1].texte).toBe('## Concept 2 — B\nDeux.\n\nSuite.');
  expect([avant, ...concepts.map((c) => c.texte)].join('').replace(/\s/g, '')).toBe(texte.replace(/\s/g, ''));
  // Une liste incomplète n’offre aucun choix : on la redemande.
  expect(parse.decouperConcepts('## Concept 1 — A\n## Concept 2 — B')).toBeUndefined();
});

test('la mémoire de série ne change ni le nombre de scènes attendu ni les prompts du film', () => {
  const p = parseMd(fixture('serie'));
  expect(p.serie).toMatchObject({ nom: 'Les patins', episode: 4, secrets: 'Zoé ignore qui a payé.' });
  expect(parse.expectedScenes(p)).toBe(1);
  expect(packageComplete(p)).toBe(true);
  expect(p.scenes[0].vid).not.toContain('Zoé ignore');
});
test('le storyboard retrouve l’ambiance, le bruitage et le silence écrits par l’IA', () => {
  const vid = parseMd(fixture('realisation')).scenes[1].vid;
  expect(parse.lireSon(vid)).toEqual({ lieu: 'patinoire vide', effet: 'lame à la réception', pause: 'avant la rotation' });
});

test('la réalisation reste lisible pour le montage hors du prompt, y compris dans un ancien scénario', () => {
  const md = fixture('realisation');
  const scene = parseMd(md).scenes[1];
  expect(scene.vid).not.toContain('RÉALISATION');
  expect(scene.vid).toMatch(/^Full-length vertical tracking shot/);
  expect(parseMd(md).scenes[2].vid).toContain('accent québécois');
  expect(parse.direction(scene)).toMatchObject({ mode: 'action', silent: true });
  const ancien = parseMd(md.replace('RÉALISATION : ACTION MUETTE\n```', '```\nRÉALISATION : ACTION MUETTE')).scenes[1];
  expect(parse.direction(ancien)).toMatchObject({ mode: 'action', silent: true });
  expect(parse.direction({ ...scene, vid: 'RÉPLIQUE 1 — LINA : "Je reste."' }).conflict).toBe(true);
});
