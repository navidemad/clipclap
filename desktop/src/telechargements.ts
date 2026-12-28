// Un fichier n’est confirmé qu’après synchronisation et renommage dans le dossier autorisé.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { type FileHandle, open } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { dans, segments } from './chemins.ts';

export const BLOC = 8 * 1024 * 1024;
const MAX_FICHIER = 64 * 1024 * 1024 * 1024;

interface Element {
  filename: string;
  fileSize: number;
  dossier?: string;
}
interface Transfert {
  poignee: FileHandle;
  dossier?: string;
  occupe: boolean;
  temporaire: string;
  final: string;
  conflit: 'overwrite' | 'uniquify';
  taille: number;
  ecrit: number;
}

function libre(chemin: string) {
  if (!existsSync(chemin)) return chemin;
  const ext = extname(chemin);
  const base = chemin.slice(0, chemin.length - ext.length);
  for (let n = 1; n < 10000; n++) {
    const essai = `${base} (${n})${ext}`;
    if (!existsSync(essai)) return essai;
  }
  throw new Error('Trop de fichiers du même nom');
}

export class Telechargements {
  private transferts = new Map<string, Transfert>();
  private registre: { prochain: number; elements: Record<string, Element> };

  constructor(
    private readonly racine: (id?: string) => string,
    private readonly fichierRegistre: string,
    /** Dossiers où relire un fichier déjà confirmé. Écrire reste réservé à `racine`. */
    private readonly lisibles: () => string[] = () => [racine()],
  ) {
    try {
      this.registre = JSON.parse(readFileSync(fichierRegistre, 'utf8'));
      if (!Number.isInteger(this.registre.prochain) || typeof this.registre.elements !== 'object') throw 0;
    } catch {
      this.registre = { prochain: 1, elements: {} };
    }
  }

  async ouvrir({ chemin, conflit, taille, dossier }: { chemin: unknown; conflit?: unknown; taille: unknown; dossier?: unknown }) {
    if (dossier !== undefined && typeof dossier !== 'string') throw new Error('Dossier invalide');
    if (conflit !== undefined && conflit !== 'overwrite' && conflit !== 'uniquify') throw new Error('Conflit invalide');
    const parts = segments(chemin);
    if (!Number.isSafeInteger(taille) || (taille as number) < 0 || (taille as number) > MAX_FICHIER) throw new Error('Taille invalide');
    // Un profil neuf (ou un dossier Téléchargements retiré) n'a pas encore ce dossier.
    const choisi = this.racine(dossier);
    if (dossier === undefined) mkdirSync(choisi, { recursive: true });
    const racine = realpathSync(choisi);
    let parent = racine;
    // Vérifier chaque parent avant d’y créer le suivant, y compris si un lien existe déjà.
    for (const segment of parts.slice(0, -1)) {
      parent = join(parent, segment);
      if (!existsSync(parent)) mkdirSync(parent);
      if (!dans(racine, realpathSync(parent))) throw new Error('Chemin refusé');
    }
    const final = resolve(parent, parts[parts.length - 1]);
    if (!dans(racine, final)) throw new Error('Chemin refusé');
    const temporaire = join(dirname(final), `.${randomUUID()}.studio-part`);
    const poignee = await open(temporaire, 'wx', 0o644);
    const id = randomUUID();
    this.transferts.set(id, {
      poignee,
      occupe: false,
      dossier,
      temporaire,
      final,
      conflit: conflit === 'overwrite' ? 'overwrite' : 'uniquify',
      taille: taille as number,
      ecrit: 0,
    });
    return id;
  }

  async bloc(id: unknown, donnees: unknown) {
    const t = this.transfert(id);
    if (t.occupe) throw new Error('Transfert occupé');
    if (!(donnees instanceof Uint8Array) || donnees.byteLength > BLOC || t.ecrit + donnees.byteLength > t.taille) {
      await this.annuler(id);
      throw new Error('Bloc invalide');
    }
    try {
      t.occupe = true;
      for (let debut = 0; debut < donnees.byteLength; ) {
        const { bytesWritten } = await t.poignee.write(donnees, debut, donnees.byteLength - debut, t.ecrit);
        if (!bytesWritten) throw new Error('Écriture incomplète');
        debut += bytesWritten;
        t.ecrit += bytesWritten;
      }
      t.occupe = false;
    } catch (e) {
      // Disque plein ou dossier retiré : ne rien laisser de partiel.
      await this.annuler(id);
      throw e;
    }
  }

  async terminer(id: unknown, empreinte?: unknown) {
    const t = this.transfert(id);
    if (t.occupe) throw new Error('Transfert occupé');
    t.occupe = true;
    try {
      if (t.ecrit !== t.taille) throw new Error('Fichier incomplet');
      // L'empreinte précède les données dans clipclap/1. Seul l'en-tête du temporaire complet est modifiable.
      if (empreinte !== undefined) {
        if (!t.final.endsWith('.clipclap') || t.taille < 36 || !(empreinte instanceof Uint8Array) || empreinte.length !== 32)
          throw new Error('Empreinte invalide');
        for (let i = 0; i < 32; ) {
          const { bytesWritten } = await t.poignee.write(empreinte, i, 32 - i, i);
          if (!bytesWritten) throw new Error('Écriture incomplète');
          i += bytesWritten;
        }
      }
      await t.poignee.sync();
      await t.poignee.close();
    } catch (e) {
      await this.annuler(id);
      throw e;
    }
    this.transferts.delete(id as string);
    const final = t.conflit === 'overwrite' ? t.final : libre(t.final);
    try {
      const racine = realpathSync(this.racine(t.dossier));
      if (!dans(racine, realpathSync(dirname(final))) || statSync(t.temporaire).size !== t.taille) throw new Error('Fichier incomplet');
      renameSync(t.temporaire, final);
    } catch (e) {
      rmSync(t.temporaire, { force: true });
      throw e;
    }
    const numero = this.registre.prochain++;
    this.registre.elements[numero] = { filename: final, fileSize: t.taille, dossier: t.dossier };
    this.enregistrer();
    return { id: numero, nom: basename(final), taille: t.taille };
  }

  async annuler(id: unknown) {
    const t = typeof id === 'string' ? this.transferts.get(id) : undefined;
    if (!t) return;
    this.transferts.delete(id as string);
    await t.poignee.close().catch(() => {});
    rmSync(t.temporaire, { force: true });
  }

  // Le fichier doit être celui du registre, au même endroit et de même taille, dans un dossier que l'utilisateur a choisi.
  retrouver(id: unknown, relatif: unknown) {
    const e = typeof id === 'number' && Number.isSafeInteger(id) ? this.registre.elements[id] : undefined;
    if (!e) throw new Error('Fichier inconnu');
    const parts = segments(relatif);
    const racine = this.lisibles()
      .filter((r) => existsSync(r))
      .map((r) => realpathSync(r))
      .find((r) => resolve(r, ...parts).normalize() === e.filename.normalize());
    const attendu = racine && resolve(racine, ...parts);
    if (
      !attendu ||
      !dans(racine, attendu) ||
      !existsSync(attendu) ||
      realpathSync(attendu).normalize() !== attendu.normalize() ||
      !statSync(attendu).isFile() ||
      statSync(attendu).size !== e.fileSize
    )
      throw new Error('Fichier introuvable');
    return attendu;
  }

  /** Fichiers en cours d'écriture : la fermeture de l'app attend ou demande confirmation. */
  get actifs() {
    return this.transferts.size;
  }

  async fermer() {
    for (const id of [...this.transferts.keys()]) await this.annuler(id);
  }

  private transfert(id: unknown) {
    const t = typeof id === 'string' ? this.transferts.get(id) : undefined;
    if (!t) throw new Error('Transfert inconnu');
    return t;
  }

  private enregistrer() {
    mkdirSync(dirname(this.fichierRegistre), { recursive: true });
    const temporaire = `${this.fichierRegistre}.tmp`;
    writeFileSync(temporaire, JSON.stringify(this.registre), { mode: 0o600 });
    renameSync(temporaire, this.fichierRegistre);
  }
}
