/* Une seule suite complète à la fois sur la machine, tous worktrees confondus, dans l’ordre d’arrivée. À plusieurs,
   les essais Electron dépassent leurs délais sans que le code soit en cause.
   Usage : node scripts/ci/tour.mjs [--journal] <commande> [arguments]
   `--journal` : hors d’un terminal, la sortie va dans .output/ci et l’écran garde les étapes puis le bilan (journal.mjs).
   Le tour est un port local tenu ouvert : le système le rend même si le processus est tué, sans verrou à nettoyer. */
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as patienter } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { attendreSecteur, batterie } from './batterie.mjs';
import { vivant } from './jetable.mjs';
import { ouvrirJournal } from './journal.mjs';

const PORT = 21730;
const HOTE = '127.0.0.1';
// Écart entre deux suites en attente quand la place se libère. La première arrivée essaie sans délai.
const ECART = 250;

// Appelle `lire` pour chaque ligne JSON reçue. Une ligne illisible vaut null.
function lignes(socket, lire) {
  let recu = '';
  socket.setEncoding('utf8');
  socket.on('data', (texte) => {
    recu += texte;
    const completes = recu.split('\n');
    recu = completes.pop();
    for (const ligne of completes) {
      let objet = null;
      try {
        objet = JSON.parse(ligne);
      } catch {}
      lire(objet);
    }
  });
}

// Rend la fonction qui libère le tour, ou null si une autre suite l'a déjà.
async function tenir(port, suite) {
  // Suites en attente, avec leur heure d’arrivée. Chacune apprend son rang avant que la place se libère, même brutalement.
  const attente = new Map();
  const classer = () => {
    const file = [...attente].filter(([, arrivee]) => arrivee).sort((a, b) => a[1] - b[1]);
    for (const [rang, [socket]] of file.entries()) socket.write(`${JSON.stringify({ rang })}\n`);
  };
  const serveur = createServer((socket) => {
    attente.set(socket, 0);
    socket.on('error', () => {});
    socket.on('close', () => {
      attente.delete(socket);
      classer();
    });
    lignes(socket, (message) => {
      if (!Number.isFinite(message?.arrivee)) return;
      attente.set(socket, message.arrivee);
      classer();
    });
    socket.write(`${JSON.stringify(suite)}\n`);
  });
  try {
    serveur.listen(port, HOTE);
    await once(serveur, 'listening');
  } catch (error) {
    if (error.code === 'EADDRINUSE') return null;
    throw error;
  }
  return () => {
    serveur.close();
    for (const socket of attente.keys()) socket.destroy();
  };
}

// Se connecte à la suite en cours. `fin` rend notre rang quand elle s'arrête, quelle qu'en soit la raison.
async function rejoindre(port, delai, arrivee) {
  const socket = connect(port, HOTE);
  let rang = 0;
  const fin = new Promise((ok) => socket.once('close', () => ok(rang)));
  socket.on('error', () => {});
  const suite = await new Promise((ok) => {
    const minuteur = setTimeout(() => ok('inconnu'), delai);
    lignes(socket, (message) => {
      clearTimeout(minuteur);
      if (Number.isInteger(message?.rang)) rang = message.rang;
      // Seul le premier message compte : la promesse ne se résout qu’une fois.
      ok(message?.commande && message.dossier && message.pid ? message : 'inconnu');
    });
    fin.then(() => {
      clearTimeout(minuteur);
      ok(null);
    });
  });
  if (suite === 'inconnu') socket.destroy();
  else socket.write(`${JSON.stringify({ arrivee })}\n`);
  return { suite, fin };
}

/** Attend que la place soit libre, la prend et rend la fonction qui la libère. */
export async function prendreTour({ port = PORT, suite, dire = console.log, delai = 10_000 }) {
  const debut = Date.now();
  let annonce;
  for (;;) {
    const liberer = await tenir(port, suite);
    if (liberer) {
      if (annonce) dire(`C’est mon tour, après ${Math.max(1, Math.round((Date.now() - debut) / 60_000))} min d’attente.`);
      return liberer;
    }
    const autre = await rejoindre(port, delai, debut);
    if (autre.suite === 'inconnu') {
      // Un programme étranger peut occuper le port. Ne jamais bloquer la suite pour lui.
      dire(`Le port ${port} est pris par un autre programme : je lance la suite sans attendre mon tour.`);
      return () => {};
    }
    // La suite s'est arrêtée entre les deux essais : la place est à reprendre.
    if (!autre.suite) {
      await patienter(50);
      continue;
    }
    const { commande, dossier, pid, depuis } = autre.suite;
    if (annonce !== pid) {
      const heure = new Date(depuis).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      dire(`Une autre suite tourne depuis ${heure} : ${commande}\n  dans ${dossier} (processus ${pid}). J’attends mon tour.`);
      annonce = pid;
    }
    await patienter((await autre.fin) * ECART);
  }
}

const ps = (...args) => execFileSync('ps', args, { encoding: 'utf8' });

function descendants(racine) {
  const liens = ps('-axo', 'pid=,ppid=')
    .trim()
    .split('\n')
    .map((ligne) => ligne.trim().split(/\s+/).map(Number));
  const trouves = [racine];
  for (const parent of trouves) for (const [pid, ppid] of liens) if (ppid === parent) trouves.push(pid);
  return trouves.slice(1);
}

// Arrêter la seule commande laisserait ses tests tourner à côté de la suite suivante : relever tout l’arbre avant.
async function arreterArbre(racine, signal, delai = 10_000) {
  const cibles = new Set([racine, ...descendants(racine)]);
  const envoyer = (s) => {
    for (const pid of cibles)
      try {
        process.kill(pid, s);
      } catch {}
  };
  envoyer(signal);
  const limite = Date.now() + delai;
  while ([...cibles].some(vivant)) {
    if (Date.now() > limite) {
      envoyer('SIGKILL');
      return;
    }
    await patienter(100);
  }
}

// Si ce script est tué net, le système rend le port mais la commande continue seule. La suite suivante la retrouve ici.
function trace(port) {
  const fichier = join(tmpdir(), `studio-suite-${port}.json`);
  const naissance = (pid) => {
    try {
      return ps('-o', 'lstart=', '-p', String(pid)).trim();
    } catch {
      return '';
    }
  };
  return {
    noter: (pid) => writeFileSync(fichier, JSON.stringify({ pid, naissance: naissance(pid) })),
    effacer: () => rmSync(fichier, { force: true }),
    async attendre(dire) {
      let reste;
      try {
        reste = JSON.parse(readFileSync(fichier, 'utf8'));
      } catch {
        return;
      }
      // Un numéro de processus resservi n’a pas la même heure de naissance.
      const active = () => reste.naissance && naissance(reste.pid) === reste.naissance;
      if (active()) dire(`La suite précédente a été coupée mais sa commande tourne encore (processus ${reste.pid}). J’attends sa fin.`);
      while (active()) await patienter(500);
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const recus = process.argv.slice(2);
  const journalise = recus[0] === '--journal';
  const [exe, ...args] = recus.slice(journalise ? 1 : 0);
  if (!exe) throw new Error('Usage : node scripts/ci/tour.mjs [--journal] <commande> [arguments]');
  const { env } = process;
  // `ci:mac` lance `ci` dans sa copie : elle a déjà le tour. Les machines de GitHub ne servent qu'à une suite.
  const libre = env.CI || env.STUDIO_TOUR;
  const port = Number(env.STUDIO_TOUR_PORT) || PORT;
  const suite = { commande: [exe, ...args].join(' '), dossier: process.cwd(), pid: process.pid, depuis: Date.now() };
  let liberer = () => {};
  // Attendre le secteur sans tenir la place : une suite lancée avec STUDIO_BATTERIE passe devant.
  // Le Mac peut être débranché pendant l’attente du tour, d’où le second contrôle.
  for (let pret = Boolean(libre); !pret; ) {
    if (!env.STUDIO_BATTERIE) await attendreSecteur();
    liberer = await prendreTour({ port, suite });
    pret = env.STUDIO_BATTERIE || !batterie();
    if (!pret) liberer();
  }
  // Windows n’a ni ps ni signaux : seule la commande y est arrêtée.
  const suivi = !libre && process.platform !== 'win32' ? trace(port) : undefined;
  await suivi?.attendre(console.log);
  suite.depuis = Date.now();
  // Dans un terminal, la personne suit la suite en direct. Dans `ci:mac` et sur GitHub, la commande qui l’entoure garde tout.
  const journal = journalise && !libre && !process.stdout.isTTY ? ouvrirJournal('.output/ci') : undefined;
  const sorties = journal ? ['ignore', journal.descripteur, journal.descripteur] : 'inherit';
  const enfant = spawn(exe, args, { stdio: sorties, env: { ...env, STUDIO_TOUR: '1' } });
  suivi?.noter(enfant.pid);
  let arret;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(signal, () => {
      process.exitCode = 128 + constants.signals[signal];
      if (process.platform === 'win32') enfant.kill(signal);
      else arret ??= arreterArbre(enfant.pid, signal);
    });
  try {
    const [code] = await once(enfant, 'close');
    await arret;
    process.exitCode ??= code ?? 1;
  } finally {
    journal?.fermer(process.exitCode ?? 1);
    suivi?.effacer();
    liberer();
  }
}
