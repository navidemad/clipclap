// Faux `dreamina-canvas` pour les essais : mêmes commandes, mêmes options et mêmes codes de sortie que l'outil 1.6.0, sans compte
// ni dépense. Il ne contient aucun appel vers l'extérieur : aucune erreur de réglage ne peut le transformer en vidéo payante.
// L'app le relance à chaque commande, comme le vrai : son état tient donc dans `faux.json`, que l'essai lit et modifie.
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEPART = {
  connecte: false,
  /** Accord donné par le créateur sur la page de Dreamina. */
  autorise: true,
  compte: 4100200300,
  credits: 5000,
  /** Crédits par seconde. */
  tarifs: { '480p': 17, '720p': 37 },
  /** Absent du catalogue quand l'offre du compte ne l'ouvre pas. */
  modeles: ['seedance_2.5'],
  /** État rendu à chaque question sur une vidéo. Le dernier se répète. */
  etapes: ['running', 'succeeded'],
  /** Vidéo servie à la réception. Sans elle, quelques octets suffisent. */
  video: '',
  /** Prochaine panne d'une commande : `{ commande, sortie, erreur, partiel, apres }`. `apres` agit une fois la commande traitée. */
  pannes: [],
  canevas: {},
  images: {},
  noeuds: {},
  accords: {},
  envois: {},
  appels: [],
};

/**
 * Lit, modifie puis enregistre l'état sans qu'une autre commande passe au milieu : l'app en lance plusieurs à la fois, et la dernière
 * écriture effacerait un canevas ou une vidéo payée. Un verrou de plus de 2 s vient d'une commande tuée par un essai d'arrêt brutal.
 */
function seul(dossier, agir) {
  mkdirSync(dossier, { recursive: true });
  const verrou = join(dossier, 'verrou');
  for (;;) {
    try {
      mkdirSync(verrou);
      break;
    } catch (e) {
      if (!['EEXIST', 'EPERM'].includes(e.code)) throw e;
      if (Date.now() - (statSync(verrou, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 2000)
        rmSync(verrou, { recursive: true, force: true });
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
  try {
    return agir();
  } finally {
    rmSync(verrou, { recursive: true, force: true });
  }
}

/** Un renommage : l'essai peut lire pendant que l'app lance une commande. */
function enregistrer(fichier, etat) {
  writeFileSync(`${fichier}.${process.pid}`, JSON.stringify(etat));
  renameSync(`${fichier}.${process.pid}`, fichier);
}

/** Lecture et réglage de l'état depuis un essai. `dossier` est celui donné à l'app. */
export function fauxDreamina(dossier) {
  const fichier = join(dossier, 'etat', 'faux.json');
  const lire = () => (existsSync(fichier) ? { ...DEPART, ...JSON.parse(readFileSync(fichier, 'utf8')) } : structuredClone(DEPART));
  return {
    lire,
    regler(changements) {
      seul(join(dossier, 'etat'), () => enregistrer(fichier, { ...lire(), ...changements }));
    },
    /** Ce que le compte aurait payé. */
    get facture() {
      const envois = Object.values(lire().envois);
      return { videos: envois.length, credits: envois.reduce((t, e) => t + e.credits, 0) };
    },
  };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const NOEUD = /^node_[0-9a-hjkmnp-tv-z]{10}$/;
// Options de chaque commande dans `dreamina-canvas schema`, réduites à celles dont l'app se sert.
const COMMANDES = {
  'auth login': ['no-browser'],
  'auth wait': ['device-code', 'timeout'],
  'auth logout': [],
  'auth account': [],
  'model ls': ['type'],
  'canvas create': ['project-id'],
  'resource upload': ['project-id', 'file', 'type', 'resource-id'],
  'resource download': ['project-id', 'output'],
  'node create video': ['project-id', 'mode', 'model', 'ratio', 'resolution', 'duration', 'count', 'title', 'prompt', 'ref'],
  'node quote': ['project-id', 'node-id'],
  'node confirm': ['project-id', 'node-id', 'credit-ceiling'],
  'node run': ['project-id', 'node-id', 'submit-id', 'credit-token'],
  'operation status': ['project-id'],
  'operation wait': ['project-id', 'timeout'],
};
const SEULES = ['no-browser', 'non-interactive'];

class Fin extends Error {
  constructor(sortie, code, champs = {}) {
    super(`Sortie ${sortie}`);
    Object.assign(this, { sortie, erreur: { code, message: 'English summary.', ...champs } });
  }
}
const invalide = (detail) => new Fin(2, 2, { diagnostics: [{ detail }] });

function lireArguments(argv) {
  const nom = Object.keys(COMMANDES).find((c) => argv.join(' ').startsWith(c));
  if (!nom) throw invalide(`unknown command ${argv.slice(0, 3).join(' ')}`);
  const options = {};
  const places = [];
  for (let i = nom.split(' ').length; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) {
      places.push(argv[i]);
      continue;
    }
    const option = argv[i].slice(2);
    if (![...COMMANDES[nom], 'profile', 'format', 'non-interactive'].includes(option)) throw invalide(`unknown flag --${option}`);
    if (SEULES.includes(option)) options[option] = true;
    else if (option === 'ref') options.ref = [...(options.ref ?? []), argv[++i]];
    else options[option] = argv[++i];
  }
  return { nom, options, places };
}

function executer(etat, nom, o, [place]) {
  if (nom === 'auth login')
    return etat.connecte
      ? { status: 'reused' }
      : {
          status: 'authorization_required',
          challenge: { deviceCode: 'code-essai', userCode: 'ABCD', verificationUriComplete: 'https://dreamina.capcut.com/essai?code=ABCD' },
        };
  if (nom === 'auth wait') {
    if (o['device-code'] !== 'code-essai') throw invalide('device-code');
    if (!etat.autorise) throw new Fin(20, 40011);
    etat.connecte = true;
    return { status: 'logged_in', state: { loggedIn: true } };
  }
  if (nom === 'auth logout') {
    etat.connecte = false;
    return { loggedOut: true };
  }
  if (!etat.connecte) throw new Fin(11, 3);
  if (nom === 'auth account') return { userId: etat.compte, availableCredits: String(etat.credits), isVip: true };
  if (nom === 'model ls')
    return {
      items: etat.modeles.map((model) => ({
        type: 'video',
        model,
        modes: [
          { name: 't2v' },
          {
            name: 'm2v',
            flags: [
              { flag: '--resolution', required: true, values: Object.keys(etat.tarifs).map((r) => r.toUpperCase()) },
              { flag: '--duration', required: true, min: 4, max: 30, step: 1 },
            ],
            references: { min: 1, max: 50, types: [{ mediaType: 'image', min: 0, max: 30 }] },
          },
        ],
      })),
    };
  if (nom === 'canvas create') {
    if (!place || !UUID.test(o['project-id'])) throw invalide('project-id');
    etat.canevas[o['project-id']] = { nom: place, compte: etat.compte };
    return { project: { projectId: o['project-id'], name: place }, current: false };
  }
  const projet = o['project-id'];
  if (etat.canevas[projet]?.compte !== etat.compte) throw new Fin(1, 40004);
  if (nom === 'resource upload') {
    if (o.type !== 'image' || !UUID.test(o['resource-id']) || !existsSync(o.file)) throw invalide('file');
    etat.images[o['resource-id']] = { octets: readFileSync(o.file).length, nom: o.file.split(/[\\/]/).at(-1) };
    return { resourceId: o['resource-id'], mediaType: 'image', sourceProjectId: projet };
  }
  if (nom === 'node create video') {
    const refs = (o.ref ?? []).map((r) => r.replace(/^res:/, ''));
    const citees = [...o.prompt.matchAll(/(?<!\\)\{\{([^}]*)\}\}/g)].map(([, r]) => r.replace(/^res:/, ''));
    const inconnue = [...refs, ...citees].find((r) => !etat.images[r]);
    if (inconnue !== undefined) throw invalide(`reference ${inconnue}`);
    if (o.mode !== 'm2v' || !refs.length) throw invalide('mode m2v has no references');
    if (!etat.modeles.includes(o.model) || o.ratio !== '9:16' || o.count !== '1') throw invalide('model, ratio or count');
    // Le catalogue écrit « 720P » : renvoyer autre chose que sa valeur ne prouverait pas qu'elle a été lue.
    const definition = o.resolution.toLowerCase();
    if (o.resolution !== definition.toUpperCase() || !etat.tarifs[definition]) throw invalide('resolution');
    if (!(Number(o.duration) >= 4 && Number(o.duration) <= 30)) throw invalide('duration');
    const nodeId = `node_${randomUUID().replaceAll('-', '').slice(0, 10)}`;
    etat.noeuds[nodeId] = { projet, prompt: o.prompt, refs, definition, duree: Number(o.duration) };
    return { node: { nodeId, type: 'video' }, mutation: { action: 'create' } };
  }
  const credits = (n) => etat.tarifs[n.definition] * n.duree;
  if (nom.startsWith('node ')) {
    const n = NOEUD.test(o['node-id']) && etat.noeuds[o['node-id']];
    if (!n) throw new Fin(1, 40004);
    if (nom === 'node quote')
      return { items: [{ nodeId: o['node-id'], maxCredits: credits(n) }], totalMaxCredits: credits(n), draftVersion: 1, confirmable: true };
    if (nom === 'node confirm') {
      if (!(Number(o['credit-ceiling']) >= credits(n))) throw new Fin(10, 40018);
      const jeton = randomUUID();
      etat.accords[jeton] = { noeud: o['node-id'], plafond: Number(o['credit-ceiling']) };
      return { creditConfirmationToken: jeton, creditCeiling: Number(o['credit-ceiling']) };
    }
    if (!UUID.test(o['submit-id'])) throw invalide('submit-id[1] is not a valid UUID.');
    const accord = etat.accords[o['credit-token']];
    // Le vrai service rejuge le brouillon au moment de l'envoi.
    if (accord?.noeud !== o['node-id'] || credits(n) > accord.plafond) throw new Fin(10, 40018);
    // Le même identifiant rend la demande d'origine, sans la payer deux fois.
    etat.envois[o['submit-id']] ??= { noeud: o['node-id'], credits: credits(n), lectures: 0 };
    return { items: [{ nodeId: o['node-id'], submitId: o['submit-id'], state: 'accepted', resources: [] }] };
  }
  if (nom === 'resource download') {
    if (!Object.keys(etat.envois).includes(place)) throw new Fin(1, 40004);
    if (etat.video) copyFileSync(etat.video, o.output);
    else writeFileSync(o.output, 'vidéo');
    return { resourceId: place, path: o.output, size: 5, sha256: '' };
  }
  const envoi = etat.envois[place];
  if (!envoi) return { operationRef: place, state: 'unknown', resources: [], submission: { state: 'absent', resubmittable: false } };
  const state = etat.etapes[Math.min(envoi.lectures++, etat.etapes.length - 1)];
  if (nom === 'operation wait' && state === 'running') throw new Fin(20, 40012);
  return {
    operationRef: place,
    state,
    resources: [{ resourceId: place, state }],
    ...(state === 'awaiting_confirmation' && { submission: { state, resubmittable: true } }),
  };
}

function commander() {
  const fichier = join(process.env.DREAMINA_CANVAS_STATE_DIR, 'faux.json');
  const etat = existsSync(fichier) ? { ...structuredClone(DEPART), ...JSON.parse(readFileSync(fichier, 'utf8')) } : structuredClone(DEPART);
  let sortie = 0;
  let reponse;
  const echouer = ({ sortie: s, erreur, partiel }) => {
    sortie = s;
    reponse = {
      schemaVersion: '2',
      ok: false,
      error: erreur,
      ...(partiel && { partialData: partiel }),
      meta: { invocationId: randomUUID() },
    };
  };
  try {
    const { nom, options, places } = lireArguments(process.argv.slice(2));
    if (options.format !== 'json' || !options['non-interactive'] || options.profile !== 'clipclap') throw invalide('global flags');
    etat.appels.push(nom);
    const i = etat.pannes.findIndex((p) => p.commande === nom);
    const panne = i < 0 ? undefined : etat.pannes.splice(i, 1)[0];
    if (panne && !panne.apres) echouer({ erreur: { code: 1, message: 'English summary.' }, ...panne });
    else {
      const data = executer(etat, nom, options, places);
      if (panne) echouer({ erreur: { code: 1, message: 'English summary.' }, ...panne });
      else reponse = { schemaVersion: '2', ok: true, data, meta: { invocationId: randomUUID() } };
    }
  } catch (e) {
    if (!(e instanceof Fin)) throw e;
    echouer(e);
  }
  enregistrer(fichier, etat);
  (sortie ? process.stderr : process.stdout).write(`${JSON.stringify(reponse)}\n`);
  process.exitCode = sortie;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) seul(process.env.DREAMINA_CANVAS_STATE_DIR, commander);
