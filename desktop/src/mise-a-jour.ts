// Mise à jour de la coquille : lit l'index signé du canal, télécharge le fichier de cette machine,
// vérifie taille et SHA-256, puis prépare son installation pour la fermeture de l'app.
// Rien ne s'installe si une seule vérification échoue : l'app garde sa version.
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream, lstatSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { type Corps, cible, type Fichier, plusRecente, verifierIndex } from './index-signe.ts';

export interface Reglages {
  /** Racine des téléchargements, ex. https://github.com/navidemad/studio-tiktok */
  depot: string;
  canal: string;
  cles: Record<string, string>;
  version: string;
  plateforme: string;
  arch: string;
  dossier: string;
  fetch?: typeof fetch;
  journal?: (message: string) => void;
}

export interface Pret {
  version: string;
  chemin: string;
}

export const urlIndex = (r: Pick<Reglages, 'depot' | 'canal'>) => `${r.depot}/releases/download/canal-${r.canal}/${r.canal}.json`;
export const urlFichier = (r: Pick<Reglages, 'depot' | 'canal'>, version: string, nom: string) =>
  `${r.depot}/releases/download/${r.canal}-v${version}/${nom}`;

async function empreinte(chemin: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(chemin), hash);
  return hash.digest('hex');
}

/** Télécharge `fichier` dans `dossier` et rend son chemin, seulement si taille et SHA-256 correspondent à l'index signé. */
export async function recuperer(
  url: string,
  fichier: Fichier,
  dossier: string,
  f: typeof fetch = fetch,
  signal?: AbortSignal,
  progres?: (recu: number) => void,
  reprise = false,
) {
  mkdirSync(dossier, { recursive: true });
  const final = join(dossier, fichier.nom);
  // Déjà téléchargé lors d'un lancement précédent : on revérifie avant de s'en servir.
  try {
    if (statSync(final).size === fichier.taille && (await empreinte(final)) === fichier.sha256) return final;
  } catch {}
  rmSync(final, { force: true });
  const partiel = `${final}.part`;
  let debut = 0;
  if (reprise) {
    const infos = lstatSync(partiel, { throwIfNoEntry: false });
    if (infos?.isFile() && infos.nlink === 1 && infos.size < fichier.taille) debut = infos.size;
  }
  const reponse = await f(url, { redirect: 'follow', signal, ...(debut && { headers: { Range: `bytes=${debut}-` } }) });
  if (!reponse.ok || !reponse.body) throw new Error(`Téléchargement refusé (HTTP ${reponse.status})`);
  const annonce = Number(reponse.headers.get('content-length'));
  if (reponse.status === 200) debut = 0;
  else if (
    !debut ||
    reponse.status !== 206 ||
    reponse.headers.get('content-range') !== `bytes ${debut}-${fichier.taille - 1}/${fichier.taille}`
  ) {
    rmSync(partiel, { force: true });
    throw new Error('Reprise du téléchargement invalide');
  }
  if (annonce && annonce !== fichier.taille - debut) throw new Error('Taille annoncée différente de l’index');
  if (!debut) rmSync(partiel, { force: true });
  const hash = createHash('sha256');
  if (debut) for await (const bloc of createReadStream(partiel)) hash.update(bloc);
  let recu = debut;
  const sortie = createWriteStream(partiel, { mode: 0o600, flags: debut ? 'a' : 'wx' });
  try {
    await pipeline(
      reponse.body as unknown as AsyncIterable<Uint8Array>,
      async function* (source) {
        for await (const morceau of source) {
          recu += morceau.byteLength;
          if (recu > fichier.taille) throw new Error('Fichier plus gros que prévu');
          progres?.(recu);
          hash.update(morceau);
          yield morceau;
        }
      },
      sortie,
    );
    if (recu !== fichier.taille) throw new Error('Fichier incomplet');
    if (hash.digest('hex') !== fichier.sha256) throw new Error('Empreinte SHA-256 différente de l’index');
    renameSync(partiel, final);
    return final;
  } catch (e) {
    // Le flux d'écriture peut encore créer le fichier après l'erreur : attendre sa fermeture avant d'effacer.
    if (!sortie.closed) await once(sortie, 'close').catch(() => {});
    if (!reprise || recu >= fichier.taille) rmSync(partiel, { force: true });
    throw e;
  }
}

/**
 * Cherche une version plus récente et la télécharge. Rend `null` quand il n'y a rien à faire.
 * Les anciens téléchargements du canal sont effacés pour ne pas encombrer le disque.
 */
export async function chercher(r: Reglages, signal?: AbortSignal): Promise<(Pret & { corps: Corps }) | null> {
  const f = r.fetch ?? fetch;
  const reponse = await f(urlIndex(r), { redirect: 'follow', signal, cache: 'no-store' });
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`Index indisponible (HTTP ${reponse.status})`);
  const corps = verifierIndex(await reponse.text(), r.cles, r.canal);
  const dossier = join(r.dossier, r.canal);
  // Un index plus ancien (rejoué ou publié par un vieux workflow) ne fait jamais redescendre l'app.
  if (!plusRecente(corps.version, r.version)) {
    rmSync(dossier, { recursive: true, force: true });
    return null;
  }
  const fichier = corps.fichiers[cible(r.plateforme, r.arch)];
  if (!fichier) {
    r.journal?.(`Version ${corps.version} sans fichier pour ${cible(r.plateforme, r.arch)}`);
    return null;
  }
  mkdirSync(dossier, { recursive: true });
  for (const nom of readdirSync(dossier)) if (nom !== corps.version) rmSync(join(dossier, nom), { recursive: true, force: true });
  const chemin = await recuperer(urlFichier(r, corps.version, fichier.nom), fichier, join(dossier, corps.version), f, signal);
  return { version: corps.version, chemin, corps };
}
