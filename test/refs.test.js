import { describe, expect, test } from 'vitest';
import { cap, mdToHtml, norm, parsePackage } from '../src/lib/parse';
import {
  aRegler,
  bilanEtape,
  fichiersParType,
  filmsDuRail,
  groupProjects,
  imageBatchLabel,
  imageDuFilm,
  matchesProject,
  problemGroups,
  prochaineAction,
  projectStage,
  projectStatus,
  refLabel,
  remaining,
  remedies,
  sectionsDuRail,
  sigleFichier,
  verdict,
} from '../src/lib/refs';
import { read } from './load.js';

describe('libellés des références', () => {
  // Les clés internes sont normalisées (sans accents) pour retrouver les planches entre les parties ;
  // l'utilisateur, lui, doit lire les noms tels que le package les écrit
  const P = parsePackage(mdToHtml(read('test/fixtures/conforme.md')));
  // Mêmes clés et mêmes noms que buildJobs
  const jobs = P.chars.map((c) => ({ out: `char:${norm(c.name)}`, name: cap(c.name) }));
  test('une planche de ce package garde ses accents (Maëlle, Inès)', () => {
    const labels = jobs.map((j) => refLabel(j.out, jobs));
    expect(labels.join(' ')).toMatch(/Maëlle/i);
    expect(labels.join(' ')).toMatch(/Inès/i);
  });
  test("une planche d'une partie précédente, absente du package, reste lisible", () => {
    expect(refLabel('char:LEA', jobs)).toBe('Lea');
  });
  test('un décor est nommé par sa scène', () => {
    expect(refLabel('scene:2', jobs)).toBe('décor scène 2');
  });
});

describe('remèdes proposés sous une tâche en échec', () => {
  test.each(['Grok Build', 'Codex'])('un quota de %s mène à son explication, sans nouvel envoi', (site) => {
    expect(remedies('quota', site)).toMatchObject([{ action: 'help', target: 'limites' }]);
  });
});

test('la cause détermine le premier geste et une demande en vol ne propose jamais une relance', () => {
  expect(remedies('connexion', 'Codex')[0]).toMatchObject({ action: 'connect' });
  // Compte vérifié depuis : le reconnecter ne servirait à rien.
  expect(remedies('connexion', 'Codex', false, true)[0].action).toBe('retry');
  expect(remedies('connexion', 'Codex', true, true).map((r) => r.action)).toEqual(['collect']);
  expect(remedies('quota', 'Codex', false, true)[0].target).toBe('limites');
  expect(remedies('delai', 'Codex')[0].action).toBe('retry');
  // Une panne de la liaison ou des frais possibles se règlent sur la ligne du compte.
  for (const code of ['liaison', 'frais']) expect(remedies(code, 'Codex')[0], code).toMatchObject({ action: 'help', target: 'account' });
  expect(remedies('panne', 'Codex')[0].action).toBe('retry');
  for (const code of ['panne', 'cle', 'cle_absente'])
    expect(
      remedies(code, 'Codex', true).some((r) => r.action === 'retry'),
      code,
    ).toBe(false);
});

describe('ce qu’il reste à produire', () => {
  // Remplace « Étape 2 sur 3 », qui ignorait les fichiers déjà faits à la main
  const jobs = [
    { group: 'char', kind: 'image', out: 'char:A' },
    { group: 'scene', kind: 'image', out: 'scene:1' },
    { group: 'scene', kind: 'image', out: 'scene:2' },
    { group: 'scene', kind: 'video', out: 'video:1' },
    { group: 'scene', kind: 'video', out: 'video:2' },
    { group: 'mini', kind: 'image', out: 'mini' },
  ];
  test('compte ce qui manque vraiment, travail manuel compris', () => {
    expect(remaining(jobs, { 'char:A': true, 'scene:1': true, 'video:1': true })).toBe(
      'Il reste 1 image de départ, 1 vidéo et la miniature',
    );
  });
  // Trois affiches coûtent trois générations : le bouton le dit avant le clic.
  test('annonce le nombre de miniatures à départager', () => {
    const lot = [...jobs, { group: 'mini', kind: 'image', out: 'mini:2' }, { group: 'mini', kind: 'image', out: 'mini:3' }];
    expect(imageBatchLabel(lot, {})).toBe('Générer 2 images et 3 miniatures au choix');
    expect(imageBatchLabel(lot, { 'scene:1': true, 'scene:2': true, mini: true, 'mini:2': true })).toBe('Générer la miniature');
    expect(remaining(lot, { 'char:A': true, 'scene:1': true, 'scene:2': true, 'video:1': true, 'video:2': true })).toBe(
      'Il reste 3 miniatures au choix',
    );
  });
  test('rien ne manque : chaîne vide', () => {
    expect(remaining(jobs, Object.fromEntries(jobs.map((j) => [j.out, true])))).toBe('');
  });
});

describe('états affichés dans la frise et le kit', () => {
  // Chaque état garde un symbole distinct : la frise ne doit jamais reposer sur la couleur seule
  test('un symbole et un mot par état, tous différents', async () => {
    const { STATES } = await import('../src/lib/states');
    const syms = Object.values(STATES).map((s) => s.icon);
    expect(new Set(syms).size).toBe(syms.length);
    expect(Object.values(STATES).every((s) => s.word.length > 0)).toBe(true);
  });
  test("une tâche prête l'emporte sur son ancien échec (fichier ajouté à la main)", async () => {
    const { stateOf } = await import('../src/lib/states');
    expect(stateOf(true, true, 'err')).toBe('ready');
    expect(stateOf(true, false, 'blocked')).toBe('blocked');
    expect(stateOf(true, false, undefined)).toBe('todo');
    expect(stateOf(false, false, 'err')).toBe('absent');
  });
  test("la carte d'une tâche qu'on refait dit « en cours », même si l'ancien fichier est encore là", async () => {
    // Sinon « Refaire » sur une image prête ne montrerait rien pendant plusieurs minutes
    const { cardState, stateWord } = await import('../src/lib/states');
    expect(cardState(true, 'run')).toBe('run');
    expect(cardState(true, 'err')).toBe('ready');
    expect(cardState(false, 'blocked')).toBe('blocked');
    expect(cardState(false, undefined)).toBe('todo');
    expect(stateWord('todo')).toBe('À faire');
  });
});

describe('une demande partie sans résultat reçu', () => {
  // Une vidéo coûte jusqu'à 15 minutes : la redemander alors que le site l'a peut-être finie double l'attente.
  // Le premier geste proposé est donc d'aller la chercher, pas de la relancer.
  test('après un délai dépassé, récupérer le résultat passe avant tout le reste', () => {
    const r = remedies('delai', 'Grok Build', true);
    expect(r[0]).toMatchObject({ label: 'Récupérer le résultat de Grok Build', action: 'collect' });
    // La ligne de « À régler » est étroite : le même geste s'y dit en trois mots
    expect(r[0].short).toBe('Récupérer');
    expect(r.map((x) => x.action)).toEqual(['collect']);
  });
  test('après une fermeture du studio, seule la récupération est proposée', () => {
    const r = remedies('panne', 'Codex', true);
    expect(r.map((x) => x.action)).toEqual(['collect']);
  });
  test('sans demande, un délai ne propose pas de récupérer un résultat inexistant', () => {
    expect(remedies('delai', 'Codex').some((x) => x.action === 'collect')).toBe(false);
  });
});

describe('« À régler » compte les causes, pas les conséquences', () => {
  // Une tâche bloquée par une autre en échec se débloque toute seule quand la première est réglée :
  // l'afficher comme un second problème fait chercher deux pannes là où il n'y en a qu'une.
  const jobs = [
    { id: 'img:2', out: 'scene:2', refs: [] },
    { id: 'vid:2', out: 'video:2', refs: ['scene:2'] },
    { id: 'img:3', out: 'scene:3', refs: ['scene:2'] },
    { id: 'vid:3', out: 'video:3', refs: ['scene:3'] },
    { id: 'mini', out: 'mini', refs: ['char:LEA'] },
  ];
  const states = {
    'img:2': { st: 'err', err: 'refus' },
    'vid:2': { st: 'blocked' },
    'img:3': { st: 'blocked' },
    'vid:3': { st: 'blocked' },
    mini: { st: 'blocked', err: 'Il manque Lea.' },
  };
  const groups = problemGroups(jobs, {}, (j) => states[j.id] || {});
  test('les tâches en attente sont rangées sous la tâche en échec, même à deux niveaux', () => {
    expect(groups.map((g) => g.job.id)).toEqual(['img:2', 'mini']);
    expect(groups[0].waiting.map((j) => j.id)).toEqual(['vid:2', 'img:3', 'vid:3']);
  });
  test('une tâche bloquée par une image que le film ne fabrique pas reste une cause à part', () => {
    expect(groups[1].waiting).toEqual([]);
    expect(groups[1].state.err).toBe('Il manque Lea.');
  });
  test('une tâche dont le fichier est arrivé entre-temps ne compte plus', () => {
    expect(problemGroups(jobs, { 'scene:2': true }, (j) => states[j.id] || {}).map((g) => g.job.id)).not.toContain('img:2');
  });
});

test('une chaîne de décors bloqués ne reparcourt pas les scènes précédentes pour chaque carte', () => {
  const jobs = Array.from({ length: 100 }, (_, i) => ({ id: String(i), out: String(i), refs: i ? [String(i - 1)] : [] }));
  let reads = 0;
  const groups = problemGroups(jobs.reverse(), {}, (j) => {
    reads++;
    return { st: j.id === '0' ? 'err' : 'blocked' };
  });
  expect(groups).toHaveLength(1);
  expect(groups[0].waiting).toHaveLength(99);
  expect(reads).toBeLessThan(400);
});
test('les scènes d’un cycle restent accessibles avec leurs dépendances', () => {
  const jobs = [
    { id: 'a', out: 'a', refs: ['b'] },
    { id: 'b', out: 'b', refs: ['a'] },
    { id: 'c', out: 'c', refs: ['b'] },
  ];
  const groups = problemGroups(jobs, {}, () => ({ st: 'blocked' }));
  expect(
    groups
      .flatMap((g) => [g.job, ...g.waiting])
      .map((j) => j.id)
      .sort(),
  ).toEqual(['a', 'b', 'c']);
});

describe('peut-on laisser tourner ?', () => {
  // Le créateur lit cette phrase avant de changer d'onglet : elle ne doit jamais rassurer à tort
  test('rien à régler et une tâche en cours : on peut partir', () => {
    expect(verdict(true, ['Vidéo, scène 2, depuis 3 min 12 s'], 0)).toBe(
      'Tu peux laisser tourner. En cours : Vidéo, scène 2, depuis 3 min 12 s.',
    );
  });
  test('une tâche à régler pendant que le reste avance : la production est dite partielle', () => {
    expect(verdict(true, ['Vidéo, scène 1, depuis 40 s'], 1)).toMatch(
      /^Production partielle : 1 tâche attend ton intervention, le reste continue\./,
    );
  });
  test("à l'arrêt avec des échecs, la phrase ne dit pas « Prêt à lancer »", () => {
    expect(verdict(false, [], 2)).toMatch(/^Production à l'arrêt : 2 tâches attendent ton intervention/);
    expect(verdict(false, [], 0)).toBe('Prêt à lancer.');
  });
});

describe('une demande partie sans résultat reçu a son propre état', () => {
  // « Échec » ferait redemander une vidéo que Grok a peut-être déjà produite : plusieurs minutes et une génération perdues
  test("elle s'affiche « à récupérer », pas « échec »", async () => {
    const { stateOf, cardState, STATES } = await import('../src/lib/states');
    expect(stateOf(true, false, 'err', true)).toBe('late');
    expect(stateOf(true, false, 'err', false)).toBe('err');
    expect(cardState(false, 'err', true)).toBe('late');
    expect(STATES.late.word).toBe('à récupérer');
    // La frise et la carte distinguent la première recherche d’une recherche infructueuse.
    expect(STATES[stateOf(true, false, 'err', true, true)].word).toBe('introuvable');
    expect(cardState(true, 'err', true, true)).toBe('unfound');
  });
  test('un ancien fichier ne masque pas une nouvelle demande à récupérer', async () => {
    const { stateOf } = await import('../src/lib/states');
    expect(stateOf(true, true, 'err', true)).toBe('late');
    expect(stateOf(true, true, 'done')).toBe('ready');
  });
});

describe('la liste des projets dit où en est chaque film', () => {
  // Deux films de même titre se distinguent par leur avancement : se tromper de projet envoie des générations au mauvais film
  test('en production, le nombre de vidéos reçues', () => {
    expect(projectStatus({ videos: 3, ready: 1, problems: 0, exported: false })).toBe('Production · 1 vidéo sur 3');
    expect(projectStatus({ videos: 3, ready: 2, problems: 0, exported: false })).toBe('Production · 2 vidéos sur 3');
  });
  test('une tâche à régler se voit depuis la liste, sans ouvrir le film', () => {
    expect(projectStatus({ videos: 3, ready: 1, problems: 2, exported: false })).toBe('À régler · 1 vidéo sur 3');
  });
  test('toutes les vidéos prêtes : il reste le montage, puis plus rien', () => {
    expect(projectStatus({ videos: 3, ready: 3, problems: 0, exported: false })).toBe('Vidéos prêtes · montage à préparer');
    expect(projectStatus({ videos: 3, ready: 3, problems: 0, exported: true })).toBe('Montage préparé');
    // Le MP4 créé par ClipClap finit le film : « Vidéos prêtes » demandait encore un montage déjà fait.
    expect(projectStatus({ videos: 3, ready: 3, problems: 0, exported: false, film: true })).toBe('Film prêt');
    // Une vidéo refaite depuis rouvre le travail, même si l’ancien MP4 existe toujours.
    expect(projectStatus({ videos: 3, ready: 2, problems: 0, exported: false, film: true })).toBe('Production · 2 vidéos sur 3');
    expect(projectStage('Film prêt')).toEqual({ group: 'done', tone: 'ok' });
  });
});

describe('état d’un projet dans la liste', () => {
  // La liste range et colore les projets d'après cet état. Un film bloqué pris pour un film fini
  // disparaîtrait sous « Terminés » : le créateur ne verrait plus qu'il doit intervenir.
  test('un film à régler ou un package à importer attend l’utilisateur, jamais « terminé »', () => {
    expect(projectStage('À régler · 3 vidéos sur 7')).toEqual({ group: 'todo', tone: 'bad', count: '3/7' });
    expect(projectStage('À régler · Préparation du montage interrompue')).toEqual({ group: 'todo', tone: 'bad' });
    expect(projectStage('Package à importer')).toEqual({ group: 'todo', tone: 'warn' });
    expect(projectStage('Vidéos prêtes · montage à préparer').group).toBe('todo');
  });
  test('seul un montage préparé ou un package généré est terminé', () => {
    expect(projectStage('Montage préparé')).toEqual({ group: 'done', tone: 'ok' });
    expect(projectStage('Package généré').group).toBe('done');
  });
  test('le travail du Studio se reconnaît, qu’il vienne du moteur ou d’une tâche en cours', () => {
    for (const status of ['En production', 'En attente', 'Pause demandée', 'Transcription…', 'Claude écrit…', 'Préparation…'])
      expect(projectStage(status)).toMatchObject({ group: 'run', tone: 'run' });
  });
  test('une production arrêtée montre ses vidéos prêtes et attend qu’on la relance', () => {
    expect(projectStage(projectStatus({ videos: 7, ready: 4, problems: 0, exported: false }))).toEqual({
      group: 'todo',
      tone: 'wait',
      count: '4/7',
    });
    expect(projectStage('Source · adaptation à demander')).toEqual({ group: 'todo', tone: 'wait' });
  });
});

describe('projets rangés par ce qu’ils attendent', () => {
  const rows = [
    { key: 'a', status: 'Montage préparé' },
    { key: 'b', status: 'À régler · 1 vidéo sur 3' },
    { key: 'c', status: 'En production' },
    { key: 'd', status: 'Package à importer' },
    { key: 'e', status: 'Montage préparé' },
  ];
  const group = (list) => groupProjects(list, (r) => projectStage(r.status).group);
  // Avec la liste par date, un film bloqué descendait sous les films finis et sortait de l'écran.
  test('ce qui demande un geste passe devant, les films finis en dernier, sans changer l’ordre par date', () => {
    expect(group(rows).map((g) => [g.label, g.rows.map((r) => r.key).join('')])).toEqual([
      ['À toi de jouer', 'bd'],
      ['En cours', 'c'],
      ['Terminés', 'ae'],
    ]);
  });
  test('un groupe vide ne laisse pas de titre orphelin', () => {
    expect(group(rows.slice(0, 1)).map((g) => g.id)).toEqual(['done']);
    expect(group([])).toEqual([]);
  });
});

// Le film ouvert lit ses planches dans l'ordre du scénario, la liste dans celui du stockage. Une image qui change
// au clic ferait croire que l'on a ouvert un autre film.
test('un film garde la même image, ouvert ou non, et sa miniature passe avant ses planches', () => {
  const scenario = ['char:MAELLE', 'char:INES'];
  expect(imageDuFilm(false, scenario)).toBe(imageDuFilm(false, [...scenario].reverse()));
  expect(imageDuFilm(true, scenario)).toBe('mini');
  expect(imageDuFilm(false)).toBeUndefined();
});

describe('films du rail', () => {
  const films = [
    { key: 'a', status: 'Vidéos prêtes · montage à préparer' },
    { key: 'b', status: 'Montage préparé' },
    { key: 'c', status: 'À régler · 1 vidéo sur 3' },
    { key: 'd', status: 'Source · adaptation à demander' },
    { key: 'e', status: 'En production' },
  ];
  const rail = (limit, ouvert) =>
    filmsDuRail(
      films,
      (f) => projectStage(f.status).tone,
      (f) => f.key === ouvert,
      limit,
    )
      .map((f) => f.key)
      .join('');
  // Le rail est le seul endroit qui suit une production depuis le Radar ou les Réglages : un vieux film
  // en production ou bloqué ne doit pas céder sa place à un brouillon plus récent.
  test('ce qui tourne puis ce qui est bloqué passent avant les plus récents', () => {
    expect(rail(5)).toBe('ecabd');
    expect(rail(2)).toBe('ec');
  });
  // Sans cela, ouvrir un ancien film depuis Projets laisserait le rail sans repère.
  test('le film ouvert garde une place sans allonger la liste', () => {
    expect(rail(3, 'd')).toBe('ecd');
    expect(rail(3, 'e')).toBe('eca');
  });
  test('une fenêtre trop basse ne montre aucun film plutôt qu’un film coupé', () => {
    expect(rail(0, 'e')).toBe('');
  });
});

describe('sections du rail', () => {
  const brouillon = { p: { key: 'draft:1' }, status: 'Package généré' };
  const film = { p: { key: 'pkg:1', brouillon: 'draft:1' }, status: 'Production · 0 vidéo sur 3' };
  const autre = { p: { key: 'draft:2' }, status: 'Adaptation · proposition à relire' };
  const rail = (rows, current = '', places = () => 8) =>
    sectionsDuRail(rows, current, places).map((s) => `${s.label} ${s.rows.map((r) => r.p.key)}`);
  // Valider le scénario garde le brouillon : le créateur voyait son projet deux fois, sans savoir lequel continuer.
  test('une adaptation validée laisse sa place au film qu’elle a créé', () => {
    expect(rail([film, brouillon, autre])).toEqual(['Productions pkg:1', 'Adaptations draft:2']);
  });
  test('sans son film, l’adaptation reste visible : c’est la seule trace du projet', () => {
    expect(rail([brouillon])).toEqual(['Adaptations draft:1']);
  });
  test('l’adaptation d’un film revient si elle est ouverte ou retravaillée', () => {
    expect(rail([film, brouillon], 'draft:1')).toEqual(['Productions pkg:1', 'Adaptations draft:1']);
    expect(rail([film, { ...brouillon, status: 'Claude écrit…' }])).toEqual(['Productions pkg:1', 'Adaptations draft:1']);
  });
  test('le second intitulé prend sa place sur les films, jamais sur les commandes du bas', () => {
    const vus = [];
    sectionsDuRail([film, autre], '', (n) => vus.push(n) && 8);
    expect(vus).toEqual([1, 2]);
  });
});

// La carte dit quoi faire : une action promise pendant que ClipClap travaille ferait relancer une génération payée.
test('chaque projet annonce son prochain geste, et rien quand il n’y en a plus', () => {
  expect(prochaineAction('En production · 1 vidéo sur 3')).toMatch(/rien à faire/);
  expect(prochaineAction('À régler · 1 vidéo sur 3')).toMatch(/débloquer/);
  expect(prochaineAction('Adaptation · proposition à relire')).toBe('Relis la proposition');
  expect(prochaineAction('Source · adaptation à demander')).toBe('Demande l’adaptation');
  expect(prochaineAction('Film prêt')).toMatch(/publie/);
  expect(prochaineAction('Film prêt', true)).toBe('');
  expect(prochaineAction('Montage préparé', true)).toBe('');
});

// Les titres viennent de vidéos françaises : sans tolérance aux accents, « pasteque » ne retrouverait rien
// et le créateur croirait son film perdu.
test('la recherche de projet ignore accents, majuscules et espaces de bord, et une recherche vide garde tout', () => {
  expect(matchesProject('Pastèque à la plage', 'pasteque')).toBe(true);
  expect(matchesProject('Pastèque à la plage', '  PLAGE ')).toBe(true);
  expect(matchesProject('Pasteque', 'pastèque')).toBe(true);
  expect(matchesProject('Citron au tribunal', 'plage')).toBe(false);
  expect(matchesProject('Citron au tribunal', '')).toBe(true);
});

describe('badge « à régler » du bandeau', () => {
  test('rien ne s’affiche quand aucune tâche n’attend, pour ne pas inquiéter à tort', () => {
    expect(aRegler(0)).toBeUndefined();
  });
  test('le nombre et l’accord suivent les tâches en attente', () => {
    expect(aRegler(1)).toEqual({ label: '1 à régler', aria: '1 tâche attend ton intervention · Voir la première' });
    expect(aRegler(3)?.aria).toBe('3 tâches attendent ton intervention · Voir la première');
  });
  test('son nom ne se confond pas avec le filtre « À régler (n) » de la frise', () => {
    expect(aRegler(2)?.aria).not.toMatch(/^À régler/);
  });
});

test('une vidéo refusée et sept jamais parties ne font pas « 8 à refaire » : on croirait devoir tout repayer', () => {
  const video = (n, echec = false) => ({ label: `Vidéo, scène ${n}`, kind: 'video', echec });
  const attente = [3, 4, 5, 6, 7, 8, 9].map((n) => video(n));
  expect(bilanEtape([video(2, true), ...attente])).toBe('Vidéo, scène 2 : à corriger, 7 vidéos en attente');
  expect(bilanEtape([video(1, true), video(2, true)])).toBe('2 vidéos à corriger');
  expect(bilanEtape([{ label: 'Image', kind: 'image', echec: false }])).toBe('1 image en attente');
});

describe('sigles de la file de production', () => {
  const planche = { group: 'char', kind: 'image', name: 'Maëlle', label: 'Planche de Maëlle' };
  const image = (n) => ({ group: 'scene', kind: 'image', n, label: `Image de départ, scène ${n}` });
  const video = (n) => ({ group: 'scene', kind: 'video', n, label: `Vidéo, scène ${n}` });
  const affiche = (proposition) => ({ group: 'mini', kind: 'image', proposition, label: `Miniature, proposition ${proposition}` });

  // Une image et la vidéo de la même scène portent le même sigle : seul leur groupe, donc leur icône, les distingue.
  test('deux fichiers d’un même groupe n’ont jamais le même sigle', () => {
    const groupes = fichiersParType([affiche(1), video(1), image(1), planche, image(2), video(2), affiche(2)]);
    expect(groupes.map((g) => [g.type, g.taches.map(sigleFichier)])).toEqual([
      ['planche', ['Maëlle']],
      ['image', ['S1', 'S2']],
      ['video', ['S1', 'S2']],
      ['miniature', ['M1', 'M2']],
    ]);
  });
  // L’ordre du lot dit ce qui part ensuite : le rangement par type ne doit pas le trier autrement.
  test('chaque groupe garde l’ordre de production, sans groupe vide', () => {
    const groupes = fichiersParType([image(4), image(1)]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].taches.map(sigleFichier)).toEqual(['S4', 'S1']);
  });
  test('une miniature déjà choisie n’a pas de rang à afficher', () => {
    expect(sigleFichier({ group: 'mini', kind: 'image', label: 'Miniature TikTok' })).toBe('Miniature');
  });
});
