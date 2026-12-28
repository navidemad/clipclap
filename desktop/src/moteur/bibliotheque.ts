import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ligne, Magasin, Media, Mode, Prise } from '../../../src/lib/platform/projets.ts';
import type { Texte } from '../../../src/lib/platform/transcription.ts';
import type { Reprise } from '../../../src/lib/platform/travaux.ts';
import { takeSource } from '../../../src/lib/takes.ts';
import { ABSENTE, type Base } from './base.ts';
import { IndexProjets } from './catalogue.ts';
import { mediaValide, Originaux } from './originaux.ts';

function verifier(magasin: Magasin, cle: string) {
  if (!['state', 'media', 'pkgs'].includes(magasin) || typeof cle !== 'string' || !cle || cle.includes('\0'))
    throw new Error('Clé de projet invalide');
}
function verifierLigne([magasin, cle, valeur]: Ligne) {
  verifier(magasin, cle);
  if (magasin === 'media') {
    if (!mediaValide(valeur)) throw new Error('Média invalide');
  } else {
    if (typeof valeur !== 'string') throw new Error('Donnée invalide');
    JSON.parse(valeur);
  }
}

export class Bibliotheque {
  private base: Base;
  private temoin: string;
  readonly fichiers: Originaux;
  private readonly lecture;
  private readonly apercus;
  private readonly index: IndexProjets;
  private readonly profil;
  private readonly ecrire;
  constructor(base: Base, dossier: string) {
    this.base = base;
    this.temoin = join(dossier, 'bibliotheque-active');
    this.fichiers = new Originaux(dossier);
    const version = base.sql.prepare('PRAGMA user_version').get()?.user_version;
    if (version !== 0 && version !== 1) throw new Error('Mets à jour ClipClap pour ouvrir ces projets.');
    base.transaction(() =>
      base.sql.exec(`
   CREATE TABLE IF NOT EXISTS projets(magasin TEXT, cle TEXT, valeur TEXT NOT NULL, PRIMARY KEY(magasin,cle)) STRICT;
   CREATE TABLE IF NOT EXISTS migration(magasin TEXT, cle TEXT, valeur TEXT NOT NULL, PRIMARY KEY(magasin,cle)) STRICT;
   CREATE TABLE IF NOT EXISTS profil(id INTEGER PRIMARY KEY CHECK(id=1)) STRICT;
   CREATE INDEX IF NOT EXISTS projets_media_id ON projets(json_extract(valeur,'$.id'))
     WHERE magasin='media' AND json_valid(valeur);
   ${version === 0 ? 'PRAGMA user_version=1;' : ''}
  `),
    );
    this.index = new IndexProjets(base);
    this.lecture = base.sql.prepare('SELECT valeur FROM projets WHERE magasin=? AND cle=?');
    this.apercus = base.sql.prepare(
      "SELECT valeur FROM projets WHERE magasin='media' AND json_valid(valeur) AND json_extract(valeur,'$.id')=? LIMIT 1",
    );
    this.profil = base.sql.prepare('SELECT id FROM profil');
    this.ecrire = base.sql.prepare(`INSERT INTO projets VALUES(?,?,?) ON CONFLICT(magasin,cle) DO UPDATE SET valeur=excluded.valeur
      WHERE projets.valeur<>excluded.valeur`);
    if (!this.active() && existsSync(this.temoin)) throw new Error(ABSENTE);
    if (this.active() && !existsSync(this.temoin)) this.marquer();
  }
  private marquer() {
    writeFileSync(this.temoin, '1', { flush: true });
  }
  active() {
    return !!this.profil.get();
  }
  private exigerActive() {
    if (!this.active()) throw new Error('Migration en cours.');
  }

  private inventaire(lignes: Ligne[]) {
    const controles = new Map<string, { taille: number; signature?: string }>();
    for (const [m, , v] of lignes) {
      if (m !== 'media') continue;
      if (!mediaValide(v)) throw new Error('Média invalide');
      const deja = controles.get(v.id);
      if (deja) {
        if (deja.taille !== v.taille) throw new Error('Tailles de média différentes.');
        continue;
      }
      const signature = this.fichiers.signature(v);
      if (signature && !this.fichiers.contient(v, true)) throw new Error('Copie manquante. Recharge ClipClap.');
      controles.set(v.id, { taille: v.taille, signature });
    }
    return (v: Media) => {
      const signature = controles.get(v.id)?.signature;
      if (signature !== this.fichiers.signature(v)) throw new Error('Un média a changé. Recharge ClipClap.');
      return !!signature;
    };
  }
  // Réconcilier aussi les copies renommées juste avant une coupure, sans compter deux fois une prise partagée.
  preparer(lignes: Ligne[]) {
    if (this.active()) throw new Error('Studio déjà migré');
    const present = this.inventaire(lignes);
    const manquants = new Map<string, number>();
    const db = this.base.sql;
    this.base.transaction(() => {
      db.exec('DELETE FROM migration');
      const inserer = db.prepare('INSERT INTO migration VALUES(?,?,?)');
      for (const ligne of lignes) {
        verifierLigne(ligne);
        const [magasin, cle, v] = ligne;
        inserer.run(magasin, cle, JSON.stringify(v));
        if (magasin === 'media' && !present(v)) manquants.set(v.id, v.taille);
      }
      this.fichiers.place([...manquants.values()].reduce((a, b) => a + b, 0));
    });
    return [...manquants.keys()];
  }

  private archiver(prises: Prise[], lignes: Ligne[], retraits: string[]) {
    if (!prises.length) return;
    const inserer = this.base.sql.prepare("INSERT INTO projets VALUES('media',?,?)");
    const films = new Set(lignes.filter(([m]) => m === 'state').map(([, k]) => k));
    const reserves = new Set([...retraits, ...lignes.filter(([m]) => m === 'media').map(([, k]) => k)]);
    for (const { cle, id } of prises) {
      verifier('media', cle);
      const film = cle.split(':')[0];
      const out = takeSource(cle.slice(film.length + 1));
      if (!film || !films.has(film) || !out || reserves.has(cle)) throw new Error('Prise invalide.');
      const ancienne = this.valeur('media', `${film}:${out}`);
      if (!ancienne || ancienne.id !== id) throw new Error('La prise a changé. Rouvre le film.');
      inserer.run(cle, JSON.stringify(ancienne));
    }
  }

  valider(lignes: Ligne[], mode: Mode = 'save', retraits: string[] = [], prises: Prise[] = []) {
    const db = this.base.sql;
    if (!['migration', 'save', 'restore'].includes(mode) || !Array.isArray(lignes) || !Array.isArray(retraits))
      throw new Error('Écriture invalide');
    if (!Array.isArray(prises) || (mode !== 'save' && prises.length)) throw new Error('Prises invalides.');
    const present = mode === 'migration' ? this.inventaire(lignes) : (v: Media) => this.fichiers.contient(v);
    this.base.transaction(() => {
      if (mode === 'migration') {
        if (this.active() || retraits.length || db.prepare('SELECT COUNT(*) AS n FROM migration').get()?.n !== lignes.length)
          throw new Error('Migration incohérente');
      } else this.exigerActive();
      if (mode !== 'save' && (retraits.length || db.prepare('SELECT 1 FROM projets LIMIT 1').get()))
        throw new Error('ClipClap contient déjà des données.');
      this.archiver(prises, lignes, retraits);
      const retirer = db.prepare("DELETE FROM projets WHERE magasin='media' AND cle=?");
      for (const cle of retraits) {
        verifier('media', cle);
        retirer.run(cle);
      }
      const inserer = mode === 'save' ? this.ecrire : db.prepare('INSERT INTO projets VALUES(?,?,?)');
      const compare = mode === 'migration' ? db.prepare('SELECT valeur FROM migration WHERE magasin=? AND cle=?') : undefined;
      for (const ligne of lignes) {
        verifierLigne(ligne);
        const [magasin, cle, v] = ligne;
        const texte = JSON.stringify(v);
        if (compare && compare.get(magasin, cle)?.valeur !== texte) throw new Error('Inventaire modifié. Recharge ClipClap.');
        if (magasin === 'media' && !present(v)) throw new Error('Copie manquante. Recharge ClipClap.');
        inserer.run(magasin, cle, texte);
      }
      if (mode === 'migration') db.exec('INSERT INTO profil VALUES(1); DELETE FROM migration');
    });
    for (const [m, k] of lignes) this.index.invalider(m, k);
    for (const k of retraits) this.index.invalider('media', k);
    if (mode === 'migration') this.marquer();
  }

  // Le processus utilitaire est le seul écrivain. Lecture et validation sont synchrones.
  transcrire(cle: string, avant: string, media: string, { transcript, tsource, sourceCues }: Texte) {
    if (typeof transcript !== 'string' || !transcript.trim() || typeof tsource !== 'string') throw new Error('Transcription vide.');
    const source = this.lire('media', cle + ':video');
    if (!cle.startsWith('draft:') || source?.id !== media || this.lire('state', cle) !== avant)
      throw new Error('Ce brouillon a changé. Vérifie le texte avant de relancer.');
    const apres = JSON.stringify({ ...JSON.parse(avant), transcript, tsource, sourceCues });
    this.valider([['state', cle, apres]], 'save', []);
  }

  apercu(id: string): Media | undefined {
    this.exigerActive();
    const row = this.apercus.get(id);
    if (!row) return;
    const m = JSON.parse(String(row.valeur));
    if (this.fichiers.contient(m)) return m;
  }
  // Lecture interne uniquement. Une archive ou une tâche isolée ne prouve jamais un envoi sur ce poste.
  reprises(projet?: string) {
    if (!this.active()) return [];
    return this.base.sql
      .prepare(`
      SELECT t.projet,t.tache,t.id,t.revision
        FROM projets s JOIN projets p ON p.magasin='pkgs' AND p.cle=s.cle
        CROSS JOIN json_each(json_extract(s.valeur,'$'),'$.jobs') j
        JOIN tentatives t ON t.id=json_extract(j.value,'$.request.id') AND t.projet=s.cle AND t.tache=j.key
       WHERE s.magasin='state' AND (? IS NULL OR s.cle=?) AND j.type='object'
         AND t.courante=1 AND t.etat IN ('verification','reussite','incertaine')
         AND json_extract(j.value,'$.sent')>0 AND json_extract(j.value,'$.request.tab') IS NULL
         AND (json_extract(j.value,'$.st')='run' OR
              (json_extract(j.value,'$.st')='err' AND json_extract(j.value,'$.pendingResult')=1))
         AND NOT coalesce(json_extract(j.value,'$.request.sansReprise'),0)
         AND NOT coalesce(json_extract(j.value,'$.request.illustration'),0)
         AND NOT coalesce(json_extract(j.value,'$.collectionFailed'),0)
         AND NOT coalesce(json_extract(j.value,'$.manual'),0)
         AND json_extract(j.value,'$.at') IS NULL
         AND (t.tache NOT LIKE 'vid:%' OR json_extract(json_extract(s.valeur,'$'),'$.imagesApproved')=1)
         AND NOT EXISTS (SELECT 1 FROM projets m WHERE m.magasin='media' AND m.cle=s.cle||':'||
            CASE WHEN t.tache LIKE 'vid:%' THEN 'video:'||substr(t.tache,5)
                 WHEN t.tache LIKE 'img:%' THEN 'scene:'||substr(t.tache,5) ELSE t.tache END)
       ORDER BY t.rowid`)
      .all(projet ?? null, projet ?? null) as Reprise[];
  }
  /** Vidéos Higgsfield acceptées pour ce film, dans l'ordre des envois. Les anciens bilans n'ont pas gardé leur identifiant. */
  videosHiggsfield(projet: string) {
    return this.base.sql
      .prepare("SELECT id,tache FROM tentatives WHERE projet=? AND revision LIKE 'magi:%' AND etat='reussite' ORDER BY rowid")
      .all(projet) as { id: string; tache: string }[];
  }
  lire(m: Magasin, k: string) {
    verifier(m, k);
    this.exigerActive();
    return this.valeur(m, k);
  }
  medias(cles: string[]): (Media | undefined)[] {
    this.exigerActive();
    if (!Array.isArray(cles) || cles.length > 500) throw new Error('Liste de médias invalide');
    return cles.map((cle) => {
      verifier('media', cle);
      return this.valeur('media', cle);
    });
  }
  private valeur(m: Magasin, k: string) {
    const row = this.lecture.get(m, k);
    if (!row) return;
    const valeur = JSON.parse(String(row.valeur));
    if (m === 'media' && !this.fichiers.contient(valeur)) throw new Error('Un média manque. Vérifie le disque.');
    return valeur;
  }
  catalogue(ids?: string[]) {
    this.exigerActive();
    return this.index.catalogue(ids);
  }
  cles(m: Magasin) {
    verifier(m, '_');
    this.exigerActive();
    return this.base.sql
      .prepare('SELECT cle FROM projets WHERE magasin=? ORDER BY cle')
      .all(m)
      .map((r) => String(r.cle));
  }
  espace() {
    this.exigerActive();
    const ids = new Set<string>();
    for (const { valeur } of this.base.sql
      .prepare("SELECT valeur FROM projets WHERE magasin='media' UNION ALL SELECT valeur FROM migration WHERE magasin='media'")
      .all()) {
      const m = JSON.parse(String(valeur));
      if (!mediaValide(m)) throw new Error('Référence de média invalide');
      ids.add(m.id);
    }
    return this.fichiers.espace(ids);
  }
  instantane(): Ligne[] {
    this.exigerActive();
    return this.base.sql
      .prepare('SELECT * FROM projets ORDER BY magasin,cle')
      .all()
      .map((r) => [r.magasin, r.cle, JSON.parse(String(r.valeur))] as Ligne);
  }
  supprimer(cle: string) {
    this.exigerActive();
    const match = /^(pkg|draft):([^:]+)$/.exec(cle);
    if (!match) throw new Error('Projet inconnu');
    const [, type, id] = match;
    this.base.transaction(() => {
      const retirer = this.base.sql.prepare('DELETE FROM projets WHERE magasin=? AND cle=?');
      retirer.run('state', '__name:' + cle);
      if (type === 'draft') {
        retirer.run('state', cle);
        retirer.run('media', cle + ':video');
      } else {
        retirer.run('pkgs', id);
        retirer.run('state', id);
        // En ordre binaire, « ; » suit immédiatement « : », même pour des suffixes non ASCII.
        this.base.sql.prepare("DELETE FROM projets WHERE magasin='media' AND cle>=? AND cle<?").run(id + ':', id + ';');
      }
    });
    this.index.invalider('state', cle);
  }
}
