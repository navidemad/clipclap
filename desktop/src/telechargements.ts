// Équivalent de chrome.downloads pour l'app : la page envoie le fichier par blocs bornés,
// la coquille l'écrit sous Téléchargements et ne répond « complete » qu'une fois le fichier fermé.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { type FileHandle, open } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { dans, segments } from './chemins.ts';

export const BLOC = 8 * 1024 * 1024;
const MAX_FICHIER = 64 * 1024 * 1024 * 1024;
export const EXTENSION_ID = 'studio-desktop';

interface Element {
  filename: string;
  fileSize: number;
}
interface Transfert {
  poignee: FileHandle;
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
    private readonly racine: () => string,
    private readonly fichierRegistre: string,
  ) {
    try {
      this.registre = JSON.parse(readFileSync(fichierRegistre, 'utf8'));
      if (!Number.isInteger(this.registre.prochain) || typeof this.registre.elements !== 'object') throw 0;
    } catch {
      this.registre = { prochain: 1, elements: {} };
    }
  }

  async ouvrir({ chemin, conflit, taille }: { chemin: unknown; conflit?: unknown; taille: unknown }) {
    const parts = segments(chemin);
    if (!Number.isSafeInteger(taille) || (taille as number) < 0 || (taille as number) > MAX_FICHIER) throw new Error('Taille invalide');
    // Un profil neuf (ou un dossier Téléchargements retiré) n'a pas encore ce dossier.
    mkdirSync(this.racine(), { recursive: true });
    const racine = realpathSync(this.racine());
    const final = resolve(racine, ...parts);
    if (!dans(racine, final)) throw new Error('Chemin refusé');
    mkdirSync(dirname(final), { recursive: true });
    // Un lien symbolique dans Téléchargements ne doit pas faire écrire ailleurs.
    if (!dans(racine, realpathSync(dirname(final)))) throw new Error('Chemin refusé');
    const temporaire = join(dirname(final), `.${randomUUID()}.studio-part`);
    const poignee = await open(temporaire, 'wx', 0o644);
    const id = randomUUID();
    this.transferts.set(id, {
      poignee,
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
    if (!(donnees instanceof Uint8Array) || donnees.byteLength > BLOC || t.ecrit + donnees.byteLength > t.taille) {
      await this.annuler(id);
      throw new Error('Bloc invalide');
    }
    try {
      await t.poignee.write(donnees, 0, donnees.byteLength, t.ecrit);
      t.ecrit += donnees.byteLength;
    } catch (e) {
      // Disque plein ou dossier retiré : ne rien laisser de partiel.
      await this.annuler(id);
      throw e;
    }
  }

  async terminer(id: unknown) {
    const t = this.transfert(id);
    try {
      if (t.ecrit !== t.taille) throw new Error('Fichier incomplet');
      await t.poignee.sync();
      await t.poignee.close();
    } catch (e) {
      await this.annuler(id);
      throw e;
    }
    this.transferts.delete(id as string);
    const final = t.conflit === 'overwrite' ? t.final : libre(t.final);
    try {
      renameSync(t.temporaire, final);
    } catch (e) {
      rmSync(t.temporaire, { force: true });
      throw e;
    }
    const numero = this.registre.prochain++;
    this.registre.elements[numero] = { filename: final, fileSize: t.taille };
    this.enregistrer();
    return numero;
  }

  async annuler(id: unknown) {
    const t = typeof id === 'string' ? this.transferts.get(id) : undefined;
    if (!t) return;
    this.transferts.delete(id as string);
    await t.poignee.close().catch(() => {});
    rmSync(t.temporaire, { force: true });
  }

  /** Forme de chrome.downloads.search : un téléchargement terminé, vérifié sur le disque. */
  chercher(id: unknown) {
    const e = typeof id === 'number' ? this.registre.elements[id] : undefined;
    if (!e) return null;
    let exists = false;
    try {
      exists = statSync(e.filename).isFile();
    } catch {}
    return { id, filename: e.filename, fileSize: e.fileSize, exists, state: 'complete', byExtensionId: EXTENSION_ID };
  }

  chemin(id: unknown) {
    return this.chercher(id)?.filename ?? null;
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
