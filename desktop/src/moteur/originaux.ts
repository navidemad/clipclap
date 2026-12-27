import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync,
  existsSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  renameSync,
  rmSync,
  statfsSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';

export const BLOC = 8 * 1024 * 1024;

import type { Media } from '../../../src/lib/platform/projets.ts';

const identifiant = /^[0-9a-f]{64}$/;
export function mediaValide(m: Media) {
  return (
    m &&
    typeof m.id === 'string' &&
    identifiant.test(m.id) &&
    Number.isSafeInteger(m.taille) &&
    m.taille >= 0 &&
    typeof m.type === 'string' &&
    m.type.length <= 256 &&
    (m.nom === undefined || (typeof m.nom === 'string' && Number.isSafeInteger(m.modifie)))
  );
}

// Même convention que les sauvegardes du Studio : SHA-256 de la liste des SHA-256 des blocs de 8 Mio.
function empreinte(fichier: string, taille: number) {
  const fd = openSync(fichier, 'r');
  try {
    const total = createHash('sha256');
    const bloc = Buffer.allocUnsafe(Math.min(BLOC, taille));
    for (let n = 0; n < taille; n += BLOC) {
      const attendu = Math.min(BLOC, taille - n);
      let lus = 0;
      while (lus < attendu) {
        const suite = readSync(fd, bloc, lus, attendu - lus, null);
        if (!suite) throw new Error('Lecture interrompue');
        lus += suite;
      }
      total.update(createHash('sha256').update(bloc.subarray(0, lus)).digest());
    }
    return total.digest('hex');
  } finally {
    closeSync(fd);
  }
}

export class Originaux {
  private dossier: string;
  private copies = new Map<string, { media: Media; chemin: string; fd: number; recus: number }>();
  constructor(dossier: string) {
    this.dossier = join(dossier, 'originaux');
    mkdirSync(this.dossier, { recursive: true });
    if (!lstatSync(this.dossier).isDirectory()) throw new Error('Dossier des originaux invalide');
    // Seul le moteur écrit ici. Les prises déjà renommées mais pas encore référencées sont conservées.
    for (const nom of readdirSync(this.dossier)) if (/^[a-f0-9-]{36}\.part$/.test(nom)) rmSync(join(this.dossier, nom));
  }

  // Bilan à la demande. Les fichiers sans lien actuel peuvent encore servir aux copies de secours.
  espace(utilises: Set<string>) {
    if (!lstatSync(this.dossier).isDirectory()) throw new Error('Dossier des originaux invalide');
    let total = 0;
    let horsProjets = 0;
    for (const id of readdirSync(this.dossier)) {
      if (!identifiant.test(id)) continue;
      const stat = lstatSync(join(this.dossier, id));
      if (!stat.isFile()) continue;
      total += stat.size;
      if (!utilises.has(id)) horsProjets += stat.size;
    }
    return { total, horsProjets };
  }

  place(octets: number) {
    const { bavail, bsize } = statfsSync(this.dossier);
    if (!Number.isSafeInteger(octets) || octets < 0 || bavail * bsize < octets + 1024 * 1024)
      throw new Error('Espace disque insuffisant. Libère de la place puis réessaie.');
  }

  contient(m: Media, verifier = false) {
    if (!mediaValide(m)) throw new Error('Référence de média invalide');
    const fichier = join(this.dossier, m.id);
    if (!existsSync(fichier)) return false;
    const stat = lstatSync(fichier);
    if (!stat.isFile() || stat.size !== m.taille || (verifier && empreinte(fichier, m.taille) !== m.id))
      throw new Error('Média endommagé. Garde ta sauvegarde et vérifie le disque.');
    return true;
  }

  // Comparer l'identité et les dates avant et après le calcul hors transaction.
  signature(m: Media) {
    if (!mediaValide(m)) throw new Error('Référence de média invalide');
    const s = lstatSync(join(this.dossier, m.id), { bigint: true, throwIfNoEntry: false });
    if (!s) return;
    if (!s.isFile() || s.size !== BigInt(m.taille)) throw new Error('Média endommagé. Vérifie le disque.');
    return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(':');
  }

  ouvrir(media: Media) {
    if (this.contient(media, true)) return null;
    this.place(media.taille);
    const cle = randomUUID();
    const chemin = join(this.dossier, cle + '.part');
    if (this.copies.size >= 32) throw new Error('Trop de copies en cours.');
    const fd = openSync(chemin, 'wx', 0o600);
    this.copies.set(cle, { media, chemin, fd, recus: 0 });
    return cle;
  }

  bloc(cle: string, bloc: Uint8Array) {
    const copie = this.copies.get(cle);
    if (!copie || !(bloc instanceof Uint8Array) || bloc.length > BLOC || copie.recus + bloc.length > copie.media.taille)
      throw new Error('Bloc invalide');
    const { fd } = copie;
    this.verifier(fd, copie.chemin);
    let n = 0;
    while (n < bloc.length) {
      const ecrit = writeSync(fd, bloc, n, bloc.length - n);
      if (!ecrit) throw new Error('Écriture interrompue');
      n += ecrit;
      copie.recus += ecrit;
    }
  }

  private verifier(fd: number, chemin: string) {
    const actuel = lstatSync(chemin);
    const fichier = fstatSync(fd);
    if (!actuel.isFile() || actuel.nlink !== 1 || fichier.ino !== actuel.ino || fichier.dev !== actuel.dev)
      throw new Error('Fichier temporaire déplacé.');
  }

  annulerTout() {
    for (const cle of this.copies.keys()) this.terminer(cle, true);
  }

  terminer(cle: string, annuler = false) {
    const copie = this.copies.get(cle);
    if (!copie) throw new Error('Copie inconnue');
    this.copies.delete(cle);
    const { chemin, media, recus } = copie;
    try {
      try {
        if (annuler) return;
        this.verifier(copie.fd, chemin);
        fsyncSync(copie.fd);
      } finally {
        closeSync(copie.fd);
      }
      if (recus !== media.taille || empreinte(chemin, recus) !== media.id) throw new Error('Copie incomplète. Recommence le transfert.');
      if (this.contient(media, true)) return;
      renameSync(chemin, join(this.dossier, media.id));
      if (process.platform !== 'win32') {
        const dir = openSync(this.dossier, 'r');
        try {
          fsyncSync(dir);
        } finally {
          closeSync(dir);
        }
      }
    } finally {
      rmSync(chemin, { force: true });
    }
  }
}
