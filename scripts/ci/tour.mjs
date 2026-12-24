/* Une seule suite complète à la fois sur la machine, tous worktrees confondus. À plusieurs, les essais Electron
   dépassent leurs délais sans que le code soit en cause.
   Usage : node scripts/ci/tour.mjs <commande> [arguments]
   Le tour est un port local tenu ouvert : le système le rend même si le processus est tué, sans verrou à nettoyer. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { pathToFileURL } from 'node:url';

const PORT = 21730;
const HOTE = '127.0.0.1';

// Rend le serveur qui tient le tour, ou null si une autre suite l'a déjà.
async function tenir(port, suite) {
  const attente = new Set();
  const serveur = createServer((socket) => {
    attente.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => attente.delete(socket));
    socket.resume();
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
    for (const socket of attente) socket.destroy();
  };
}

// Se connecte à la suite en cours. `fin` se résout quand elle s'arrête, quelle qu'en soit la raison.
async function rejoindre(port, delai) {
  const socket = connect(port, HOTE);
  const fin = new Promise((ok) => socket.once('close', ok));
  socket.on('error', () => {});
  const suite = await new Promise((ok) => {
    let recu = '';
    const minuteur = setTimeout(() => ok('inconnu'), delai);
    socket.setEncoding('utf8');
    socket.on('data', (texte) => {
      recu += texte;
      if (!recu.includes('\n')) return;
      clearTimeout(minuteur);
      try {
        const lu = JSON.parse(recu.slice(0, recu.indexOf('\n')));
        ok(lu.commande && lu.dossier && lu.pid ? lu : 'inconnu');
      } catch {
        ok('inconnu');
      }
    });
    fin.then(() => {
      clearTimeout(minuteur);
      ok(null);
    });
  });
  if (suite === 'inconnu') socket.destroy();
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
    const autre = await rejoindre(port, delai);
    if (autre.suite === 'inconnu') {
      // Un programme étranger peut occuper le port. Ne jamais bloquer la suite pour lui.
      dire(`Le port ${port} est pris par un autre programme : je lance la suite sans attendre mon tour.`);
      return () => {};
    }
    // La suite s'est arrêtée entre les deux essais : la place est à reprendre.
    if (!autre.suite) {
      await new Promise((ok) => setTimeout(ok, 50));
      continue;
    }
    const { commande, dossier, pid, depuis } = autre.suite;
    if (annonce !== pid) {
      const heure = new Date(depuis).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      dire(`Une autre suite tourne depuis ${heure} : ${commande}\n  dans ${dossier} (processus ${pid}). J’attends mon tour.`);
      annonce = pid;
    }
    await autre.fin;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [exe, ...args] = process.argv.slice(2);
  if (!exe) throw new Error('Usage : node scripts/ci/tour.mjs <commande> [arguments]');
  const { env } = process;
  // `ci:mac` lance `ci` dans sa copie : elle a déjà le tour. Les machines de GitHub ne servent qu'à une suite.
  const libre = env.CI || env.STUDIO_TOUR;
  const suite = { commande: [exe, ...args].join(' '), dossier: process.cwd(), pid: process.pid, depuis: Date.now() };
  const liberer = libre ? () => {} : await prendreTour({ port: Number(env.STUDIO_TOUR_PORT) || PORT, suite });
  suite.depuis = Date.now();
  const enfant = spawn(exe, args, { stdio: 'inherit', env: { ...env, STUDIO_TOUR: '1' } });
  // Garder le tour jusqu'à la fin réelle de la suite, même interrompue.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => enfant.kill(signal));
  try {
    const [code] = await once(enfant, 'close');
    process.exitCode = code ?? 1;
  } finally {
    liberer();
  }
}
