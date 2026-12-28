// @vitest-environment node
import { expect, test } from 'vitest';
import { choixDe, departDe, ecranDe, ecrans, enTete, parcoursDe, precedent, stadeDe, suivant } from '../src/lib/creation';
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
    Fin: 'Histoire complète',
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

// Le metaprompt impose un cliffhanger à une suite ou à une série : annoncer une fin fermée ferait promettre ce que l’IA n’écrira pas.
test('la demande annonce la fin que l’IA écrira, à part du ton', () => {
  const fin = (d) => choixDe({ ...vide, ...d }).find((c) => c.nom === 'Fin');
  expect(fin({ options: ['humour', 'suite'] })).toEqual({ ecran: 'ton', nom: 'Fin', valeur: 'À suivre' });
  expect(choixDe({ ...vide, options: ['humour', 'suite'] }).find((c) => c.nom === 'Ton').valeur).toBe('Avec de l’humour');
  expect(fin({ transcript: 'Une clé' }).detail).toMatch(/source finit en suspens/);
  expect(fin({ idea: 'Un match' }).detail).toMatch(/idée annonce une suite/);
  // Rien à choisir dans un épisode : ni « Histoire complète », ni bouton qui mènerait à un écran sans réglage.
  expect(fin({ idea: 'La suite', bible })).toMatchObject({ valeur: 'À suivre', detail: expect.stringMatching(/épisode/) });
  expect(fin({ idea: 'La suite', bible }).ecran).toBeUndefined();
  expect(enTete('ton', { depart: 'idee', video: false, writer: 'Claude', serie: true }).title).not.toContain('fin');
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
