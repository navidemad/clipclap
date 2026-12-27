import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ligne, Magasin, Media, Mode } from '../../../src/lib/platform/projets.ts';
import type { Texte } from '../../../src/lib/platform/transcription.ts';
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

  // Réconcilier aussi les copies renommées juste avant une coupure, sans compter deux fois une prise partagée.
  preparer(lignes: Ligne[]) {
    if (this.active()) throw new Error('Studio déjà migré');
    const manquants = new Map<string, number>();
    const db = this.base.sql;
    this.base.transaction(() => {
      db.exec('DELETE FROM migration');
      const inserer = db.prepare('INSERT INTO migration VALUES(?,?,?)');
      for (const ligne of lignes) {
        verifierLigne(ligne);
        const [magasin, cle, v] = ligne;
        inserer.run(magasin, cle, JSON.stringify(v));
        if (magasin === 'media' && !this.fichiers.contient(v, true)) manquants.set(v.id, v.taille);
      }
      this.fichiers.place([...manquants.values()].reduce((a, b) => a + b, 0));
    });
    return [...manquants.keys()];
  }

  valider(lignes: Ligne[], mode: Mode = 'save', retraits: string[] = []) {
    const db = this.base.sql;
    if (!['migration', 'save', 'restore'].includes(mode) || !Array.isArray(lignes) || !Array.isArray(retraits))
      throw new Error('Écriture invalide');
    this.base.transaction(() => {
      if (mode === 'migration') {
        if (this.active() || retraits.length || db.prepare('SELECT COUNT(*) AS n FROM migration').get()?.n !== lignes.length)
          throw new Error('Migration incohérente');
      } else this.exigerActive();
      if (mode !== 'save' && (retraits.length || db.prepare('SELECT 1 FROM projets LIMIT 1').get()))
        throw new Error('ClipClap contient déjà des données.');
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
        if (magasin === 'media' && !this.fichiers.contient(v, mode === 'migration')) throw new Error('Copie manquante. Recharge ClipClap.');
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
