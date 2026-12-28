import { once } from 'node:events';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lancer } from './agent.mjs';
import { ErreurSure, limiteImages, margeBrouillon, verifierBrouillon, verifierPNG } from './gardes.mjs';
import { verifierMP4 } from './grok.mjs';
import { ChoixIndisponible } from './modeles.mjs';
import { demande, demandeImage, demandeTikTok, diffusion, lire, trame } from './protocole.mjs';
import { ErreurTikTok, lireTikTok } from './tiktok.mjs';

const arret = new AbortController();
const annuler = () => arret.abort();
process.stdin.on('end', annuler);
process.stdin.on('error', annuler);
process.stdout.on('error', annuler);
process.on('SIGTERM', annuler);

async function envoyer(message) {
  if (arret.signal.aborted) throw new Error('Arrêté');
  if (!process.stdout.write(trame(message))) await once(process.stdout, 'drain', { signal: arret.signal });
}

// Une interruption après la génération ne doit pas obliger à payer deux fois.
function cache(id, extension) {
  const dir = join(process.cwd(), '..', 'recuperation');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const name of readdirSync(dir)) {
    if (!/^[a-f0-9-]{36}\.(png|mp4)$/.test(name)) continue;
    const path = join(dir, name);
    if (statSync(path, { throwIfNoEntry: false })?.mtimeMs < Date.now() - 86400000) rmSync(path, { force: true });
  }
  return join(dir, `${id}.${extension}`);
}
function retrouver(id, extension) {
  try {
    return readFileSync(cache(id, extension));
  } catch {
    throw new ErreurSure('Copie locale indisponible. Ajoute le fichier à la main ou relance la tâche');
  }
}
async function travail() {
  const cfg = JSON.parse(readFileSync(join(process.cwd(), 'installation.json'), 'utf8'));
  if (process.argv[2] !== cfg.origin) throw new Error('Origine inconnue');
  process.env.PATH = cfg.path;
  const q = await lire(process.stdin);
  if (q?.agent === 'tiktok') return tiktok(demandeTikTok(q));
  const { agent, modeTexte, duration, writing, text, images, check, id, collect } = demande(q);
  const brouillon = q.agent === 'claude-brouillon';
  const imageCodex = agent === 'codex' && !modeTexte && !check && !collect;
  const extension = agent === 'grok' ? 'mp4' : 'png';
  const prompt =
    check || collect ? undefined : [{ type: 'text', text: agent === 'codex' && !modeTexte ? demandeImage(text) : text }, ...images];
  const flux = diffusion(envoyer);
  const r = collect
    ? { media: retrouver(collect, extension) }
    : await lancer(agent, prompt, {
        exe: cfg[agent],
        duration,
        modeTexte,
        writing,
        signal: arret.signal,
        apercu: flux.apercu,
        avantEnvoi: (avant) => {
          if (brouillon) verifierBrouillon(avant);
          return envoyer({
            started: true,
            stream: modeTexte,
            ...(imageCodex && { limiteImages: limiteImages(avant, q.autreImageEnCours === true) }),
          });
        },
      });
  if (!check) {
    const media = r.media ?? r.image;
    if (agent === 'grok') verifierMP4(media);
    else if (!modeTexte) verifierPNG(media);
    if (id) {
      // Un disque plein ne doit pas faire perdre un fichier qui peut encore atteindre le Studio.
      try {
        writeFileSync(cache(id, extension), media, { flag: 'wx', mode: 0o600 });
      } catch {}
    }
    const data = modeTexte ? r.texte : media.toString('base64');
    if (!data?.trim()) throw new ErreurSure('Réponse vide');
    await flux.terminer(data);
  }
  await envoyer({
    done: true,
    cut: !!r.cut,
    catalog: r.catalog,
    quota: r.quota,
    ...(brouillon && { suiteBrouillons: margeBrouillon(r.apres) }),
    ...(imageCodex && { limiteImages: limiteImages(r.apres) }),
  });
}

// La source TikTok passe par ici plutôt que par un onglet : le même module servira l’application de bureau.
async function tiktok({ url, essai, texte }) {
  let r;
  try {
    r = await lireTikTok(url, { essai, texte, signal: arret.signal });
  } catch (e) {
    if (e instanceof ErreurTikTok || arret.signal.aborted) throw e;
    throw new ErreurTikTok('TikTok ne répond pas. Vérifie ta connexion puis réessaie.');
  }
  const { index, total } = r.video ?? {};
  await envoyer({ info: r.info, subs: r.subs, ...(r.video && { video: { index, total } }) });
  if (r.video) await diffusion(envoyer).terminer(r.video.data.toString('base64'));
  await envoyer({ done: true });
}

try {
  await travail();
} catch (e) {
  // Les erreurs des SDK peuvent contenir le prompt ou les informations du compte.
  const sure = e instanceof ErreurSure || e instanceof ErreurTikTok || e instanceof ChoixIndisponible;
  await envoyer(
    sure ? { error: e.message.slice(0, 120), code: e.code ?? 'panne' } : { error: 'Échec de la liaison ACP', code: 'liaison' },
  ).catch(() => {});
} finally {
  process.stdin.destroy();
}
