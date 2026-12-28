// @vitest-environment node
import { expect, test } from 'vitest';
import {
  choixDe,
  departDe,
  ecranDe,
  ecrans,
  enTete,
  etatAdaptation,
  facons,
  ongletsCreation,
  parcoursDe,
  precedent,
  repere,
  stadeDe,
  suivant,
  texteCourt,
} from '../src/lib/creation';
import { ENTETE_RETOURS } from '../src/lib/retoursTikTok';

const vide = {
  url: '',
  author: '',
  desc: '',
  duration: 0,
  transcript: '',
  tsource: '',
  frames: [],
  options: [],
  ctype: '',
  changes: '',
  turns: [],
};
const bible = { nom: 'Les Pressés', episode: 2 };

// Un brouillon d’une version précédente n’a pas d’écran : il doit s’ouvrir là où son travail se voit, jamais sur la page d’accueil.
test('un ancien brouillon s’ouvre où son travail se voit', () => {
  expect(ecranDe(vide)).toBe('depart');
  expect(ecranDe({ ...vide, idea: '' })).toBe('source');
  expect(ecranDe({ ...vide, transcript: 'Une clé' })).toBe('source');
  expect(ecranDe({ ...vide, transcript: 'Une clé', styleId: 'robots' })).toBe('demande');
  expect(ecranDe({ ...vide, transcript: 'Une clé', cible: 45 })).toBe('demande');
  expect(ecranDe({ ...vide, transcript: 'Une clé', turns: [{}] })).toBe('proposition');
});

test('un brouillon rouvert revient à l’écran quitté, sauf si cet écran n’a plus rien à montrer', () => {
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'duree' })).toBe('duree');
  // Demande interrompue avant la première réponse : la proposition serait vide, la demande est prête à repartir.
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'proposition' })).toBe('demande');
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'proposition' }, true)).toBe('proposition');
  // Une version plus récente a pu enregistrer un écran que celle-ci ne connaît pas.
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'inconnu' })).toBe('source');
  // « Style » et « Durée et ton » ont été coupés en deux : l’ancien écran s’ouvre sur sa première moitié.
  expect(ecranDe({ ...vide, transcript: 'Une clé', ecran: 'style' })).toBe('ambiance');
  expect(ecranDe({ ...vide, turns: [{}], ecran: 'style' })).toBe('ambiance');
});

test('un point de départ jamais retenu se déduit de ce que contient le brouillon', () => {
  expect(departDe({ ...vide, idea: 'Un match', depart: 'lien' })).toBe('idee');
  expect(departDe({ ...vide, url: 'https://www.tiktok.com/@a/video/1' })).toBe('lien');
  expect(departDe({ ...vide, frames: [{}] })).toBe('video');
  expect(departDe({ ...vide, transcript: 'Une clé' })).toBe('texte');
});

test('un épisode de série garde ses personnages : leur écran se saute, et rien ne ramène au point de départ', () => {
  expect(suivant('source', vide)).toBe('personnages');
  expect(suivant('source', { bible })).toBe('ambiance');
  expect(precedent('ambiance', { bible, turns: [] })).toBe('source');
  // L’écran reste accessible depuis la demande, et Continuer y repart dans l’ordre.
  expect(suivant('personnages', { bible })).toBe('ambiance');
  expect(precedent('source', { bible, turns: [] })).toBeUndefined();
  expect(precedent('source', vide)).toBe('depart');
  expect(precedent('source', { turns: [{}] })).toBeUndefined();
  expect(suivant('demande', vide)).toBeUndefined();
  expect(parcoursDe(vide)).toEqual(['source', 'personnages', 'ambiance', 'camera', 'duree', 'ton', 'demande']);
});

// Trois rangées de navigation s’empilaient et la caméra se réglait sous un onglet « Personnages » : une seule ligne nomme chaque partie.
test('chaque choix de l’histoire a sa partie, et la coche suit les réponses du créateur, pas l’ordre des écrans', () => {
  const d = { ...vide, turns: [], transcript: 'Une clé', regles: ['camera'] };
  const lire = (ecran, brouillon, etat) =>
    ongletsCreation(ecran, brouillon, { current: stadeDe(ecran), reached: 1, pret: true, contenu: true, ...etat });
  const histoire = lire('ton', d);
  expect(histoire.map((o) => o.nom)).toEqual(['Personnages', 'Ambiance', 'Caméra', 'Durée', 'Ton', 'Demande', 'Adaptation', 'Scénario']);
  expect(histoire.filter((o) => o.ici).map((o) => o.nom)).toEqual(['Ton']);
  expect(histoire.filter((o) => o.fait).map((o) => o.nom)).toEqual(['Caméra']);
  // Rien à relire avant la réponse de l’IA : les deux dernières parties restent fermées et disent quoi faire.
  expect(histoire.filter((o) => !o.ouvert).map((o) => o.nom)).toEqual(['Adaptation', 'Scénario']);
  expect(histoire.every((o) => o.ouvert || o.raison)).toBe(true);
  // Demande partie : tous les choix sont faits, et l’adaptation se rouvre depuis n’importe lequel.
  const relue = lire('proposition', { ...d, turns: [{ who: 'claude' }] }, { current: 2, reached: 2 });
  expect(relue.filter((o) => o.fait)).toHaveLength(6);
  expect(relue.find((o) => o.ici).nom).toBe('Adaptation');
  // Un épisode de série saute ses personnages, sauf quand on revient les changer.
  expect(lire('ton', { ...d, bible })[0].nom).toBe('Ambiance');
  expect(lire('personnages', { ...d, bible })[0].nom).toBe('Personnages');
});

test('la ligne de la source ramène au point de départ tant qu’il peut encore changer', () => {
  const lire = (ecran, d, contenu = true) =>
    ongletsCreation(ecran, { ...vide, turns: [], ...d }, { current: 0, reached: 0, pret: false, contenu }).map((o) => o.nom);
  expect(lire('depart', {}, false)).toEqual(['Point de départ']);
  expect(lire('source', { url: 'https://www.tiktok.com/' })).toEqual(['Point de départ', 'Vidéo TikTok']);
  expect(lire('source', { idea: 'Un match', turns: [{}] })).toEqual(['Ton idée']);
  expect(lire('source', { idea: 'La suite', bible })).toEqual(['Ton idée']);
});

test('les écrans restent dans les deux premières étapes du bandeau, la proposition ouvre la suivante', () => {
  expect(ecrans.map(stadeDe)).toEqual([0, 0, 1, 1, 1, 1, 1, 1, 2]);
});

// Parti d’une idée ou d’un texte, une consigne qui parle de vidéo enverrait chercher un fichier que le créateur n’a pas.
test('la consigne de la source parle de ce que le créateur a apporté', () => {
  const s = { video: false, writer: 'Claude' };
  expect(enTete('source', { ...s, depart: 'idee' }).title).toBe('Décris ton idée');
  expect(JSON.stringify(enTete('source', { ...s, depart: 'idee' }))).not.toMatch(/source|vidéo|transcription/);
  expect(enTete('source', { ...s, depart: 'lien' }).title).toContain('lien');
  expect(enTete('source', { ...s, depart: 'lien', video: true }).title).toBe('Vérifie la vidéo TikTok');
  expect(enTete('source', { ...s, depart: 'video', video: true }).title).toBe('Vérifie ta vidéo');
  expect(enTete('source', { ...s, depart: 'texte' }).title).toBe('Colle les dialogues');
  expect(enTete('source', { ...s, depart: 'idee', serie: true }).title).toBe('Raconte la suite');
  expect(enTete('demande', { ...s, depart: 'lien' }).sub).toContain('avant ton clic');
});

test('la demande dit ce que l’app fera d’un choix laissé libre', () => {
  const valeurs = (d) => Object.fromEntries(choixDe({ ...vide, ...d }).map((c) => [c.nom, c.valeur]));
  expect(valeurs({ transcript: 'Une clé' })).toEqual({
    Source: 'Tes dialogues',
    Personnages: 'Fruits humanoïdes',
    Ambiance: 'Automatique',
    Caméra: 'Automatique',
    Durée: 'Automatique · 70 à 80 s',
    Ton: 'Fidèle à la source',
    Fin: 'À suivre',
  });
  const choisi = valeurs({ idea: 'Un match', ctype: 'parfum', options: ['twist', 'longue'], regie: { roles: [], ambiance: 'Suspense' } });
  expect(choisi).toMatchObject({
    Source: 'Ton idée',
    Personnages: 'parfum',
    Ambiance: 'Suspense',
    Durée: 'Version longue · 90 à 110 s',
    // Ce ton n’est plus proposé, mais il part encore : la demande le montre, et « Modifier » mène à l’écran qui le retire.
    Ton: 'Gros retournement final',
  });
});

test('la demande annonce la fin que l’IA écrira, à part du ton, et mène à l’écran qui la change', () => {
  const fin = (d) => choixDe({ ...vide, ...d }).find((c) => c.nom === 'Fin');
  for (const d of [{ transcript: 'Une clé' }, { idea: 'La suite', bible }]) {
    expect(fin(d)).toMatchObject({ ecran: 'ton', valeur: 'À suivre' });
    expect(fin({ ...d, options: ['finale'] })).toMatchObject({ ecran: 'ton', valeur: 'Dernier épisode' });
  }
  expect(choixDe({ ...vide, options: ['humour', 'finale'] }).find((c) => c.nom === 'Ton').valeur).toBe('Avec de l’humour');
});

test('la demande montre le détail ajouté au style, sauf derrière une description libre', () => {
  const detail = (d) => choixDe({ ...vide, styleDetail: 'cheveux longs', ...d }).find((c) => c.nom === 'Personnages').detail;
  expect(detail({ styleId: 'robots' })).toBe('cheveux longs');
  expect(detail({})).toBe('cheveux longs');
  expect(detail({ ctype: 'parfum' })).toBeUndefined();
});

// Le nom du service ne sert que là où la demande part vers lui : avant, il fait croire que l’app travaille déjà.
test('avant l’envoi, un choix automatique parle de l’IA sans la nommer', () => {
  expect(JSON.stringify(choixDe({ ...vide, transcript: 'Une clé' }))).toContain('L’IA');
  const noms = ecrans.filter((e) => e !== 'demande').map((e) => enTete(e, { depart: 'lien', video: false, writer: 'Claude' }));
  expect(JSON.stringify(noms)).not.toContain('Claude');
});

// Ces réglages n’ont plus d’écran. Ils partent encore avec la demande : les taire ferait écrire l’IA sur des consignes que le créateur ne voit pas.
test('un ancien réglage sans écran se lit dans la demande et peut s’y retirer', () => {
  const retirables = (d) => choixDe({ ...vide, transcript: 'Une clé', ...d }).filter((c) => c.retrait);
  expect(retirables({})).toEqual([]);
  const role = { nom: 'Le juge', styleId: 'humains-comedie', accent: 'Québécois', debit: 'Posé' };
  const [roles, precision, radar] = retirables({
    regie: { roles: [role] },
    changes: 'Au café',
    pistesRadar: { actions: ['Ouvre sur la dispute.'] },
  });
  expect(roles).toMatchObject({ retrait: 'roles', valeur: 'Le juge' });
  expect(roles.detail).toMatch(/comédie.*Québécois.*débit posé/);
  expect(precision).toMatchObject({ retrait: 'precision', valeur: 'Au café' });
  expect(radar).toMatchObject({ retrait: 'radar', valeur: 'Ouvre sur la dispute.' });
});

test('les chiffres TikTok se lisent avant l’envoi, puis la demande dit seulement s’ils sont partis', () => {
  const retour = { episode: 2, comparees: 5, mesures: [], garder: ['Garde ce ton.'], essayer: ['Ouvre plus vite.'] };
  const ligne = (d) => choixDe({ ...vide, idea: 'La suite', ...d }, [retour]).find((c) => c.nom === 'Chiffres TikTok');
  expect(ligne({})).toMatchObject({ valeur: 'Épisode 2', detail: 'Garde ce ton. Ouvre plus vite.', ecran: 'source' });
  expect(ligne({ sansRetours: true })).toBeUndefined();
  // Un relevé reçu après l’envoi change les pistes : les afficher ferait croire que l’IA les a reçues.
  expect(ligne({ turns: [{ who: 'me', text: 'La suite' }] })).toBeUndefined();
  const partie = ligne({ turns: [{ who: 'me', text: ENTETE_RETOURS }] });
  expect(partie.valeur).toBe('Envoyés avec ta demande');
  expect(partie.detail).toBeUndefined();
});

// Le haut disait « Histoire », la barre de gauche « Source » : on ne savait plus à quelle étape on était.
test('la barre latérale nomme l’étape de l’en-tête, et ne devine pas celle d’un brouillon fermé', () => {
  const source = 'Source · adaptation à demander';
  for (const ecran of ecrans) expect(etatAdaptation(source, ecran)).toBe(repere(ecran));
  expect(repere('source')).toBe('Source');
  expect(repere('demande')).toBe('Histoire · Demande');
  // Fermé, le brouillon est peut-être déjà à l’écran Demande : « Source » serait un pari.
  expect(etatAdaptation(source)).toBe('Demande à envoyer');
  expect(etatAdaptation('Adaptation · proposition à relire')).toBe('Histoire · Adaptation');
  // Revenir changer un choix depuis la proposition change aussi l’en-tête.
  expect(etatAdaptation('Adaptation · proposition à relire', 'ton')).toBe('Histoire · Ton');
  for (const etat of ['Concept à choisir', 'Claude écrit…', 'En production', 'Scénario à importer'])
    expect(etatAdaptation(etat, 'demande')).toBeUndefined();
});

// Le film finit sur une question, sauf le dernier épisode. Promettre ici « la chute » contredisait la ligne « Fin » juste au-dessus.
test('la façon de faire ne promet pas la fin de la source : la ligne « Fin » de la demande est seule à l’annoncer', () => {
  for (const { detail } of facons({})) expect(detail).not.toMatch(/chute|fin(?!\p{L})/iu);
  expect(facons({ idea: 'Un match' }).map((f) => [f.titre, f.libre])).toEqual([
    ['Développer mon idée', false],
    ['Explorer trois pistes', true],
  ]);
});

test('un texte bien plus court que le film prévient que l’IA inventera le reste, à chaque durée', () => {
  const douze = 'T’es viré, Tino ! Tu répares trop bien, mes clients ne reviennent plus !';
  const texte = (d) => texteCourt({ ...vide, useFrames: true, transcript: douze, ...d });
  expect(texte({})).toEqual({ parole: 5, film: '70 à 80 s' });
  expect(texte({ cible: 300 }).film).toBe('300 s');
  expect(texte({ options: ['longue'] }).film).toBe('90 à 110 s');
  // Les respirations et les gestes remplissent l’autre moitié : prévenir à chaque film ferait ignorer l’avertissement.
  expect(texte({ transcript: 'mot '.repeat(100) })).toBeUndefined();
  expect(texte({ transcript: 'mot '.repeat(100), cible: 300 })).toBeTruthy();
  // Une vidéo presque muette raconte son histoire par ses images. Une idée tient toujours en une phrase.
  expect(texte({ frames: [{}] })).toBeUndefined();
  expect(texte({ frames: [{}], useFrames: false })).toBeTruthy();
  expect(texte({ idea: 'Un match' })).toBeUndefined();
  expect(texte({ transcript: ' ' })).toBeUndefined();
  const duree = choixDe({ ...vide, transcript: douze }).find((c) => c.nom === 'Durée');
  expect(duree.detail).toMatch(/5 s.*inventera le reste/);
});

// Un personnage et un décor différents par ambiance empêchaient de comparer la lumière seule.
test('chaque ambiance a sa propre image, tirée de la même scène et livrée avec l’app', async () => {
  const { ambiances } = await import('../src/lib/regie');
  const { existsSync } = await import('node:fs');
  expect(new Set(ambiances.map((a) => a.image)).size).toBe(ambiances.length);
  for (const { image } of ambiances) {
    expect(image).toMatch(/^\/ambiances\//);
    expect(existsSync(`src/public${image}`), image).toBe(true);
  }
});

// Ce qui part à l’IA se voit toujours avant l’envoi. Un bloc laissé vide n’ajoute personne.
test('la demande d’une suite montre chaque nouveau personnage décrit', () => {
  const nouveaux = [
    { nom: 'Bruno', role: 'Le patron', type: 'Humain' },
    { nom: '', role: 'Une voisine', type: '' },
    { nom: ' ', role: '', type: '' },
  ];
  const lignes = (d) => choixDe({ ...vide, idea: 'La suite', nouveaux, ...d }).filter((c) => c.nom === 'Nouveau personnage');
  expect(lignes({ bible }).map((c) => [c.valeur, c.detail])).toEqual([
    ['Bruno', 'Humain · Le patron'],
    ['Nom choisi par l’IA', 'Une voisine'],
  ]);
  expect(lignes({})).toEqual([]);
});
