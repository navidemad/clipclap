// Équivalent de chrome.storage.local : un fichier JSON dans le dossier de l'app.
// Écriture atomique (fichier temporaire puis renommage) : une coupure ne laisse jamais un JSON tronqué.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

type Valeurs = Record<string, unknown>;
const MAX = 32 * 1024 * 1024;

export class Stockage {
  private valeurs: Valeurs;
  private file: Promise<void> = Promise.resolve();

  constructor(private readonly fichier: string) {
    try {
      const lu = JSON.parse(readFileSync(fichier, 'utf8'));
      this.valeurs = lu && typeof lu === 'object' && !Array.isArray(lu) ? lu : {};
    } catch {
      this.valeurs = {};
    }
  }

  lire(cles?: unknown): Valeurs {
    const liste =
      cles == null ? Object.keys(this.valeurs) : typeof cles === 'string' ? [cles] : Array.isArray(cles) ? cles : Object.keys(cles);
    const sortie: Valeurs = {};
    for (const cle of liste)
      if (typeof cle === 'string' && Object.hasOwn(this.valeurs, cle)) sortie[cle] = structuredClone(this.valeurs[cle]);
    // chrome.storage accepte un objet de valeurs par défaut.
    if (cles && typeof cles === 'object' && !Array.isArray(cles))
      for (const [cle, defaut] of Object.entries(cles)) if (!(cle in sortie)) sortie[cle] = defaut;
    return sortie;
  }

  ecrire(objet: unknown) {
    if (!objet || typeof objet !== 'object' || Array.isArray(objet)) throw new Error('Réglages invalides');
    // Refuser ce que JSON ne sait pas relire : chrome.storage fait de même.
    const copie = JSON.parse(JSON.stringify(objet)) as Valeurs;
    return this.enregistrer({ ...this.valeurs, ...copie });
  }

  retirer(cles: unknown) {
    const liste = typeof cles === 'string' ? [cles] : Array.isArray(cles) ? cles : [];
    const suivant = { ...this.valeurs };
    for (const cle of liste) if (typeof cle === 'string') delete suivant[cle];
    return this.enregistrer(suivant);
  }

  private enregistrer(suivant: Valeurs) {
    const texte = JSON.stringify(suivant);
    if (texte.length > MAX) throw new Error('Réglages trop volumineux');
    // Les écritures se suivent dans l'ordre des appels, comme dans le navigateur.
    const ecriture = this.file.then(() => {
      mkdirSync(dirname(this.fichier), { recursive: true });
      const temporaire = `${this.fichier}.${process.pid}.tmp`;
      try {
        writeFileSync(temporaire, texte, { mode: 0o600 });
        renameSync(temporaire, this.fichier);
      } catch (e) {
        rmSync(temporaire, { force: true });
        throw e;
      }
      this.valeurs = suivant;
    });
    this.file = ecriture.catch(() => {});
    return ecriture;
  }
}
