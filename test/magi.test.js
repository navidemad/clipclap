import { expect, test } from 'vitest';
import {
  bordsMuets,
  coupesPrevues,
  donneesMagi,
  erreurPrompt,
  lirePrompt,
  plansParles,
  promptsValides,
  TEXTE_MAX,
  voixParlees,
} from '../src/lib/magi';
import { fixture, parse, read } from './load';

const pkg = parse.parsePackage(parse.mdToHtml(fixture('conforme')));
const scene = pkg.scenes[0];
const complet = `IMAGES:
@Image1 = opening frame of this clip, first shot only
@Image2 = reference sheet of MAËLLE
CLIP: Maëlle finds the empty rack.
VOICES:
MAËLLE: voix adulte femme, timbre chaud, débit rapide.
French from France, each speaker keeps exactly the accent of their own line.
TIMELINE:
[0-2.5s] Close-up, slow push-in: MAËLLE (@Image2), shocked: "Ma robe ?!"
[2.5-6s] Medium shot. MAËLLE (@Image2), rising: “Qui a fait ça ?”
SOUND: quiet room. No music.
QUALITY: stable motion, no subtitles.`;

test('une réplique peut couvrir deux plans, mais aucun mot ne change : la vidéo est payante et le montage incruste ce texte', () => {
  expect(lirePrompt(complet, scene, 2)).toBe(complet);
  expect(lirePrompt('```text\n' + complet + '\n```\n', scene, 2)).toBe(complet);
  for (const [avant, apres] of [
    ['Ma robe ?!', 'Ma belle robe ?!'],
    ['Qui a fait ça ?', 'Who did this?'],
    [' “Qui a fait ça ?”', ' no dialogue'],
  ])
    expect(() => lirePrompt(complet.replace(avant, apres), scene, 2)).toThrow(/répliques ne sont pas celles du scénario/);
});

test('la voix de la fiche est recopiée telle quelle : reformulée à chaque scène, elle changerait d’une vidéo à l’autre', () => {
  const voix = voixParlees(pkg, scene);
  expect(voix).toEqual([{ nom: 'MAËLLE', voix: 'voix adulte femme, timbre chaud, débit rapide' }]);
  expect(lirePrompt(complet, scene, 2, voix)).toBe(complet);
  const traduite = complet.replace('voix adulte femme, timbre chaud, débit rapide', 'warm adult female voice, fast pace');
  expect(() => lirePrompt(traduite, scene, 2, voix)).toThrow(/la voix de MAËLLE n’est pas celle de sa fiche/);
  // Citée ailleurs que dans sa rubrique, elle ne verrouille rien.
  const ailleurs = traduite.replace('CLIP: ', 'CLIP: voix adulte femme, timbre chaud, débit rapide. ');
  expect(() => lirePrompt(ailleurs, scene, 2, voix)).toThrow(/la voix de MAËLLE/);
  // Un personnage muet ou inconnu n'a pas de voix à recopier, et n'empêche pas l'écriture.
  expect(voixParlees(pkg, { vid: 'She turns silently.' })).toEqual([]);
  expect(voixParlees(pkg, { vid: 'RÉPLIQUE 1 — UN PASSANT : "Bonjour."' })).toEqual([]);
});

test('des guillemets dans une fiche de voix ne deviennent pas une réplique', () => {
  const chars = [{ ...pkg.chars[0], voice: 'voix chaude, traîne sur "robe"' }];
  expect(voixParlees({ chars }, scene)).toEqual([{ nom: 'MAËLLE', voix: 'voix chaude, traîne sur robe' }]);
  expect(donneesMagi({ ...pkg, chars }, 1, [{ cle: 'char:MAELLE', nom: 'Maëlle' }]).personnages[0].voix).not.toContain('"');
});

test('les plans de la scène d’avant sont transmis pour varier le plan fort, sans ses paroles', () => {
  const { plans_precedents } = donneesMagi(pkg, 2, [], complet);
  expect(plans_precedents).toContain('slow push-in');
  expect(plans_precedents).not.toMatch(/["“”]|IMAGES|SOUND/);
  expect(donneesMagi(pkg, 1, [])).not.toHaveProperty('plans_precedents');
});

test('une scène muette refuse toute parole inventée', () => {
  const muette = { dur: 6, vid: 'She turns silently.' };
  expect(() => lirePrompt(complet, muette, 2)).toThrow(/répliques/);
  const silence = complet.replace('"Ma robe ?!"', 'no dialogue').replace('“Qui a fait ça ?”', 'no dialogue');
  expect(lirePrompt(silence, muette, 2)).toBe(silence);
});

test('des plans qui dépassent, se chevauchent ou s’arrêtent trop tôt sont refusés avant paiement', () => {
  for (const [avant, apres] of [
    ['[2.5-6s]', '[2.5-8s]'],
    ['[2.5-6s]', '[2.5-5s]'],
    ['[2.5-6s]', '[2-6s]'],
    ['[2.5-6s]', '[3-6s]'],
    ['[0-2.5s]', '[1-2.5s]'],
  ])
    expect(() => lirePrompt(complet.replace(avant, apres), scene, 2)).toThrow(/ne couvrent pas les 6 secondes/);
});

test('une réplique pressée est refusée avant paiement : le modèle avale ou déforme les mots', () => {
  // Sur « Le garage de Tino », douze mots prévus à 2,5 mots par seconde étaient tassés en 3 s entre deux plans muets.
  const replique = "Quatre ans chez Brando, et il me jette. Demain, j'ouvre mon garage !";
  const parlee = (debit, dur = 6) => ({ dur, vid: `RYTHME : ${debit} | geste 0 s | silence 0 s\nRÉPLIQUE 1 — TINO : "${replique}"` });
  const prompt = (plans) => complet.replace(/TIMELINE:[\s\S]*?(?=SOUND:)/, `TIMELINE:\n${plans}\n`);
  const presse = prompt(`[0-1.5s] He kneels.\n[1.5-4.5s] TINO (@Image2): "${replique}"\n[4.5-6s] He looks up.`);
  expect(() => lirePrompt(presse, parlee('naturel'), 2)).toThrow(/réplique qui commence à 1.5 s manque de temps/);
  const pose = prompt(`[0-4.8s] TINO (@Image2): "${replique}"\n[4.8-6s] He looks up.`);
  expect(lirePrompt(pose, parlee('naturel'), 2)).toBe(pose);
  // Le débit choisi pour le personnage décide : le même plan suffit à une voix vive, pas à une voix posée.
  const quatre = prompt(`[0-4s] TINO (@Image2): "${replique}"\n[4-6s] He looks up.`);
  expect(lirePrompt(quatre, parlee('vif'), 2)).toBe(quatre);
  expect(() => lirePrompt(quatre, parlee('naturel'), 2)).toThrow(/manque de temps/);
  // Partagée entre deux plans, chacun doit tenir ses propres mots.
  const partage = (coupe) =>
    prompt(`[0-${coupe}s] TINO (@Image2): "Quatre ans chez Brando, et il me jette."\n[${coupe}-6s] TINO: "Demain, j'ouvre mon garage !"`);
  expect(lirePrompt(partage(3.5), parlee('naturel'), 2)).toBe(partage(3.5));
  expect(() => lirePrompt(partage(2), parlee('naturel'), 2)).toThrow(/commence à 0 s/);
  // Un scénario trop bavard reste possible s'il parle toute la scène : sinon aucune réponse ne passerait jamais.
  const plein = prompt(`[0-4s] TINO (@Image2): "${replique}"`);
  expect(lirePrompt(plein, parlee('posé', 4), 2)).toBe(plein);
});

test('la première scène parle dès la première image : un début muet laisse le temps de passer à la vidéo suivante', () => {
  // La scène 1 du « Garage de Tino » montrait 1,5 s de regards avant « T'es viré ! ».
  const tino = parse.parsePackage(read('test/fixtures/garage-de-tino/scenario.html'));
  const { texte } = JSON.parse(read('test/fixtures/garage-de-tino/film.json')).magi[1];
  const images = new Set(texte.match(/@Image\d+/g)).size;
  expect(() => lirePrompt(texte, tino.scenes[0], images, [], true)).toThrow(/film commence par 1,5 s sans parole/);
  const muet = complet.replace(
    /\[0-2.5s\][^"]*"Ma robe \?!"\n\[2.5-6s\][^“]*“/,
    '[0-1s] She stares.\n[1-6s] MAËLLE (@Image2): “Ma robe ?! ',
  );
  expect(() => lirePrompt(muet, scene, 2, [], true)).toThrow(/commence par 1 s sans parole/);
  // Les autres scènes gardent le droit de commencer par un geste.
  expect(lirePrompt(muet, scene, 2)).toBe(muet);
  expect(lirePrompt(complet, scene, 2, [], true)).toBe(complet);
  // Une ouverture sans aucune parole est un choix du scénario, pas un retard.
  const sansParole = complet.replace(/: ["“].*["”]$/gm, '. No dialogue.');
  expect(lirePrompt(sansParole, { ...scene, vid: 'She stares.' }, 2, [], true)).toBe(sansParole);
});

test('la consigne vidéo reconnaît la première scène avec les mots que le Studio lui envoie', () => {
  // Une valeur renommée d'un seul côté laisserait revenir le début muet, sans aucune erreur visible.
  const { scene_precedente } = donneesMagi(pkg, 1, []);
  const regle = read('src/public/prompt-magi.txt')
    .split('\n')
    .find((l) => l.includes(`« ${scene_precedente} »`));
  expect(regle).toMatch(/première réplique.*premier plan/);
  expect(donneesMagi(pkg, 2, []).scene_precedente).not.toBe(scene_precedente);
});

test('l’IA reçoit le temps à laisser à chaque réplique, selon le débit de son personnage', () => {
  const vid =
    'RYTHME : posé, vif | geste 0 s | silence 0 s\nRÉPLIQUE 1 — INÈS : "Rends-moi cette robe."\nRÉPLIQUE 2 — MAËLLE : "Jamais de la vie !"';
  const film = { ...pkg, scenes: [{ ...scene, vid }] };
  expect(donneesMagi(film, scene.n, []).secondes_par_replique).toEqual([1.5, 1.4]);
  // Sans débit noté, un ancien film suit le débit vif du scénario.
  const ancien = { ...pkg, scenes: [{ ...scene, vid: vid.replace(/^RYTHME.*\n/, '') }] };
  expect(donneesMagi(ancien, scene.n, []).secondes_par_replique).toEqual([1, 1.4]);
});

test('chaque image jointe est citée et aucun repère ne vise une image absente', () => {
  expect(() => lirePrompt(complet, scene, 3)).toThrow(/l’image 3 n’est pas utilisée/);
  expect(() => lirePrompt(complet, scene, 1)).toThrow(/@Image2 ne correspond à aucune image jointe/);
  // @Image10 ne doit pas compter pour @Image1.
  expect(() => lirePrompt(complet.replace('@Image1 ', '@Image10 '), scene, 10)).toThrow(/l’image 1 n’est pas utilisée/);
  expect(erreurPrompt('@Image0', 2)).toMatch(/@Image0/);
  expect(erreurPrompt('  ', 2)).toBeTruthy();
  expect(erreurPrompt('x'.repeat(TEXTE_MAX + 1), 2)).toMatch(/Raccourcis/);
  expect(erreurPrompt('Texte libre @Image2', 2)).toBe('');
});

test('l’IA reçoit les voix, les répliques exactes et l’ordre des images, sans personnage absent', () => {
  const donnees = donneesMagi(pkg, 1, [
    { cle: 'scene:1', nom: 'image de départ de la scène 1' },
    { cle: 'char:MAELLE', nom: 'Maëlle' },
  ]);
  expect(donnees.images).toEqual(['@Image1 : image de départ de la scène 1', '@Image2 : Maëlle']);
  expect(donnees.repliques).toEqual(['Ma robe ?! Qui a fait ça ?']);
  expect(donnees.personnages.map((c) => [c.nom, c.voix])).toEqual([['MAËLLE', 'voix adulte femme, timbre chaud, débit rapide']]);
  expect(donnees.scene_precedente).toMatch(/première scène/);
  expect(donneesMagi(pkg, 2, []).personnages.map((c) => c.nom)).toEqual(['INÈS']);
});

test('la consigne demande les rubriques que le Studio contrôle', () => {
  // Une rubrique renommée d'un seul côté ferait refuser toutes les réponses.
  const consigne = read('src/public/prompt-magi.txt');
  for (const rubrique of ['IMAGES:', 'VOICES:', 'AUDIO:', 'TIMELINE:', 'SOUND:', 'QUALITY:'])
    expect(consigne).toMatch(new RegExp(`^${rubrique}`, 'm'));
  expect(consigne).toContain('@Image1');
  // Les champs cités par la consigne existent dans les données envoyées.
  for (const champ of ['plans_precedents', 'voix', 'secondes_par_replique']) expect(consigne).toContain(`« ${champ} »`);
});

test('la consigne laisse à chaque personnage l’accent et la hauteur de sa fiche', () => {
  // « standard French » et « never shrill », ajoutés à toutes les scènes, contredisaient une fiche à l'accent du Sud
  // ou à la voix qui monte dans l'aigu : le personnage perdait ce qui le fait reconnaître.
  const ajout = read('src/public/prompt-magi.txt').match(/^VOICES:.*?Ensuite : (.*? never robotic\.)/m)[1];
  expect(ajout).toContain('keeps exactly the accent, pitch and pace of their own line');
  expect(ajout).not.toMatch(/standard|shrill|high-pitched|parisian|neutral/i);
});

test('la prononciation se précise à côté de la réplique, sans la changer ni passer pour une parole', () => {
  // Happy Wan a dit « Tu repères trop bien » au lieu de « répares » : la blague tombait et la scène était à repayer.
  const consigne = read('src/public/prompt-magi.txt');
  const exemple = consigne.match(/par exemple : (the word répare pronounced [^.]+)\./)[1];
  // Le mot redouté, une fois écrit dans le prompt, peut être dit à la place du bon.
  expect(exemple).not.toMatch(/repère/);
  expect(consigne).toMatch(/Ne cite jamais le mot à éviter/);
  const guide = complet.replace('shocked: "Ma', `shocked, ${exemple}: "Ma`);
  expect(guide).not.toBe(complet);
  expect(lirePrompt(guide, scene, 2)).toBe(guide);
  // Entre guillemets, l’indication compterait comme une réplique et ferait refuser tout le prompt.
  expect(() => lirePrompt(complet.replace('shocked: "Ma', 'shocked, pronounced "ré-PAR": "Ma'), scene, 2)).toThrow(/répliques/);
});

test('un premier ou un dernier plan sans réplique est un geste demandé, pas un blanc', () => {
  const plans = (...lignes) => `VOICES:\nMAËLLE: "voix"\nTIMELINE:\n${lignes.join('\n')}\nSOUND: no "music".`;
  const parle = (t) => `[${t}] MAËLLE (@Image2): "Ma robe ?!"`;
  const geste = (t) => `[${t}] Close-up.\nThe plate falls on the crate.`;
  expect(bordsMuets(plans(geste('0-1.5s'), parle('1.5-4.4s'), geste('4.4-6s')))).toEqual({ debut: true, fin: true });
  expect(bordsMuets(plans(parle('0-3.8s'), geste('3.8-6s')))).toEqual({ debut: false, fin: true });
  // Un plan muet au milieu est déjà gardé : seuls les bords se coupent.
  expect(bordsMuets(plans(parle('0-2s'), geste('2-4s'), parle('4-6s')))).toEqual({ debut: false, fin: false });
  expect(plansParles(plans(geste('0-1.5s'), parle('1.5-4.4s'), geste('4.4-6s')))).toEqual([{ start: 1.5, end: 4.4 }]);
  expect(plansParles('Texte libre "Ma robe ?!"')).toEqual([]);
  // Chaque plan après le premier commence par une coupe voulue : le contrôle de la vidéo ne doit pas la signaler.
  expect(coupesPrevues(plans(geste('0-1.5s'), parle('1.5-4.4s'), geste('4.4-6s')))).toEqual([1.5, 4.4]);
  expect(coupesPrevues(plans(parle('0-6s')))).toEqual([]);
  expect(coupesPrevues('Texte libre @Image1')).toEqual([]);
  // Un prompt réécrit à la main sans plans ne dit rien des gestes.
  for (const texte of [undefined, '', 'Texte libre @Image1']) expect(bordsMuets(texte)).toEqual({ debut: false, fin: false });
});

test('une sauvegarde modifiée ne fait pas entrer un prompt illisible', () => {
  expect(promptsValides({ 1: { texte: 'a', source: 'b' } })).toBe(true);
  for (const v of [null, [], { x: { texte: 'a', source: 'b' } }, { 1: {} }, { 1: { texte: 'x'.repeat(TEXTE_MAX + 1), source: '' } }])
    expect(promptsValides(v)).toBe(false);
});
