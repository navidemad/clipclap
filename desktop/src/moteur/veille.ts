import { type AnalyseGardee, type Archive, type Mesure, type Radar, verifierAnalyse, verifierRadar } from '../../../src/lib/radar.ts';
import { type LectureGardee, type Texte, verifierLecture, verifierTexte } from '../../../src/lib/radarLecture.ts';
import type { Base } from './base.ts';

// Historique du Radar, dans radar.sqlite : séparé des films, il ne gonfle ni les sauvegardes ni leur restauration
// (docs/architecture/radar/03-historique.md). Un compteur n'est jamais écrasé : chaque relevé ajoute un point.
export type Point = [releve: number, vues: number];
export type OperationVeille =
  | { nom: 'enregistrer'; args: [Radar] }
  | { nom: 'historique'; args: [string[]] }
  | { nom: 'archive'; args: [] }
  | { nom: 'suivies'; args: [] }
  | { nom: 'suivre'; args: [string, boolean] }
  | { nom: 'analyses'; args: [string[]] }
  | { nom: 'garderAnalyse'; args: [string, unknown] }
  | { nom: 'lectures'; args: [string[]] }
  | { nom: 'garderLectures'; args: [Record<string, unknown>] }
  | { nom: 'textes'; args: [string[]] }
  | { nom: 'garderTextes'; args: [Record<string, unknown>] }
  | { nom: 'apparitions'; args: [string[]] }
  | { nom: 'visiter'; args: [] };

const CONSERVATION = 30 * 86400000;
const MAX_SUIVIES = 500;
// Le collecteur rend 130 vidéos par passage : 30 jours restent sous cette borne, qui protège seulement la page.
const MAX_ARCHIVE = 3000;
const id = (v: unknown): v is string => typeof v === 'string' && /^\d{15,22}$/.test(v);

export class Veille {
  constructor(private base: Base) {
    const version = Number(base.sql.prepare('PRAGMA user_version').get()?.user_version);
    if (version < 0 || version > 6) throw new Error('Mets à jour ClipClap pour ouvrir le Radar.');
    base.transaction(() => {
      base.sql.exec(`
        CREATE TABLE IF NOT EXISTS mesure(video TEXT NOT NULL, releve INTEGER NOT NULL, vues INTEGER NOT NULL, PRIMARY KEY(video, releve)) STRICT, WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS suivi(video TEXT PRIMARY KEY, ajout INTEGER NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS analyse(video TEXT PRIMARY KEY, date INTEGER NOT NULL, contenu TEXT NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS lecture(video TEXT PRIMARY KEY, date INTEGER NOT NULL, contenu TEXT NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS apparition(video TEXT PRIMARY KEY, date INTEGER NOT NULL) STRICT, WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS visite(id INTEGER PRIMARY KEY CHECK(id = 1), date INTEGER NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS fiche(video TEXT PRIMARY KEY, releve INTEGER NOT NULL, langue TEXT NOT NULL, contenu TEXT NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS texte(video TEXT PRIMARY KEY, date INTEGER NOT NULL, contenu TEXT NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS passage(id INTEGER PRIMARY KEY CHECK(id=1), date INTEGER NOT NULL) STRICT;
      `);
      if (version < 6) base.sql.exec('PRAGMA user_version=6');
    });
  }

  /** Garde le relevé et le point précédent qu'il cite, puis oublie les mesures de plus de 30 jours. */
  enregistrer(data: Radar) {
    verifierRadar(data);
    const maintenant = Date.now();
    const date = Date.parse(data.date);
    // Tolérer un léger décalage des horloges sans laisser le collecteur effacer l'historique.
    if (date > maintenant + 15 * 60000) throw new Error('Vérifie la date de ton ordinateur et du relevé.');
    const db = this.base.sql;
    this.base.transaction(() => {
      // Une mesure déjà connue reste telle quelle : deux sources ne s'additionnent pas.
      const ajouter = db.prepare('INSERT OR IGNORE INTO mesure VALUES(?,?,?)');
      // L'heure où le Studio reçoit une vidéo pour la première fois, pas celle du relevé : un relevé lu en retard
      // reste nouveau pour qui ne l'a pas encore vu.
      const apparue = db.prepare('INSERT OR IGNORE INTO apparition VALUES(?,?)');
      // La dernière mesure complète : sans elle, une vidéo sortie du relevé perd sa chaîne, sa légende et ses partages.
      const decrire = db.prepare(
        `INSERT INTO fiche VALUES(?,?,?,?) ON CONFLICT(video) DO UPDATE
         SET releve=excluded.releve, langue=excluded.langue, contenu=excluded.contenu WHERE excluded.releve > fiche.releve`,
      );
      // Un relevé vide avance aussi la fenêtre. À la première lecture, reprendre le dernier point de l'ancien profil.
      const precedent =
        db.prepare('SELECT date FROM passage WHERE id=1').get()?.date ??
        db.prepare('SELECT max(releve) AS date FROM mesure WHERE releve<=?').get(maintenant)?.date;
      const dernier = Math.max(Number(precedent ?? date), date);
      db.prepare('INSERT INTO passage VALUES(1,?) ON CONFLICT(id) DO UPDATE SET date=excluded.date WHERE date<excluded.date').run(dernier);
      const limite = dernier - CONSERVATION;
      for (const x of data.rows) {
        if (Date.parse(x.releve) < limite) continue;
        ajouter.run(x.video, Date.parse(x.releve), x.vues);
        apparue.run(x.video, maintenant);
        decrire.run(x.video, Date.parse(x.releve), data.profiles[x.auteur], JSON.stringify(x));
        if (x.depuis && x.avant !== undefined) ajouter.run(x.video, Date.parse(x.depuis), x.avant);
      }
      db.prepare('DELETE FROM mesure WHERE releve < ?').run(limite);
      db.prepare('DELETE FROM fiche WHERE releve < ?').run(limite);
      db.prepare('DELETE FROM analyse WHERE date < ?').run(maintenant - CONSERVATION);
      db.prepare('DELETE FROM lecture WHERE date < ?').run(maintenant - CONSERVATION);
      // Une vidéo épinglée reste au relevé des mois : effacer son texte la ferait rouvrir sur TikTok tous les 30 jours.
      db.prepare('DELETE FROM texte WHERE date < ? AND video NOT IN (SELECT video FROM mesure)').run(maintenant - CONSERVATION);
      // Une vidéo épinglée reste au relevé des mois : effacer son arrivée la ferait passer pour nouvelle tous les 30 jours.
      db.prepare('DELETE FROM apparition WHERE date < ? AND video NOT IN (SELECT video FROM mesure)').run(maintenant - CONSERVATION);
    });
  }

  historique(ids: unknown) {
    verifierIds(ids);
    const series: Record<string, Point[]> = {};
    if (!ids.length) return series;
    const lignes = this.base.sql
      .prepare(`SELECT video, releve, vues FROM mesure WHERE video IN (${ids.map(() => '?').join(',')}) ORDER BY video, releve`)
      .all(...ids);
    for (const { video, releve, vues } of lignes) {
      const liste = series[String(video)] ?? [];
      liste.push([Number(releve), Number(vues)]);
      series[String(video)] = liste;
    }
    return series;
  }

  /** Toutes les vidéos vues depuis 30 jours, y compris celles sorties du relevé. Une fiche illisible est ignorée. */
  archive() {
    const archive: Archive = { rows: [], profiles: {} };
    const lignes = this.base.sql.prepare('SELECT langue, contenu FROM fiche ORDER BY releve DESC, video LIMIT ?').all(MAX_ARCHIVE);
    for (const { langue, contenu } of lignes) {
      try {
        const x = JSON.parse(String(contenu)) as Mesure;
        verifierRadar({ date: x.releve, profiles: { [x.auteur]: String(langue) }, rows: [x] });
        archive.rows.push(x);
        // La fiche la plus récente donne la langue de la chaîne.
        archive.profiles[x.auteur] ??= String(langue);
      } catch {}
    }
    return archive;
  }

  suivies() {
    return this.base.sql
      .prepare('SELECT video FROM suivi ORDER BY ajout')
      .all()
      .map((l) => String(l.video));
  }

  suivre(video: unknown, oui: unknown) {
    if (!id(video) || typeof oui !== 'boolean') throw new Error('Vidéo du Radar invalide');
    const db = this.base.sql;
    this.base.transaction(() => {
      if (!oui) return db.prepare('DELETE FROM suivi WHERE video=?').run(video);
      if (db.prepare('SELECT 1 FROM suivi WHERE video=?').get(video)) return;
      if (Number(db.prepare('SELECT count(*) AS n FROM suivi').get()?.n) >= MAX_SUIVIES)
        throw new Error('Tu suis déjà 500 vidéos. Retire celles qui ne t’intéressent plus.');
      db.prepare('INSERT OR IGNORE INTO suivi VALUES(?,?)').run(video, Date.now());
    });
  }

  /** Analyses ChatGPT gardées pour ces vidéos. Une analyse illisible est ignorée plutôt que d'empêcher les autres. */
  analyses(ids: unknown) {
    verifierIds(ids);
    const gardees: Record<string, AnalyseGardee> = {};
    if (!ids.length) return gardees;
    const lignes = this.base.sql
      .prepare(`SELECT video, date, contenu FROM analyse WHERE video IN (${ids.map(() => '?').join(',')})`)
      .all(...ids);
    for (const { video, date, contenu } of lignes) {
      try {
        const o = JSON.parse(String(contenu));
        gardees[String(video)] = { date: Number(date), analyse: verifierAnalyse(o, o?.contenu) };
      } catch {}
    }
    return gardees;
  }

  /** Remplace l'analyse précédente de la vidéo. La page envoie l'analyse, le moteur la revérifie avant de l'écrire. */
  garderAnalyse(video: unknown, analyse: unknown) {
    if (!id(video)) throw new Error('Vidéo du Radar invalide');
    const a = verifierAnalyse(analyse, (analyse as { contenu?: unknown } | null)?.contenu);
    const date = Date.now();
    this.base.sql.prepare('INSERT OR REPLACE INTO analyse VALUES(?,?,?)').run(video, date, JSON.stringify(a));
    return { date, analyse: a };
  }

  /** Lectures des légendes gardées pour ces vidéos. Une ligne illisible est ignorée : la vidéo redevient à lire. */
  lectures(ids: unknown) {
    verifierIds(ids);
    const gardees: Record<string, LectureGardee> = {};
    if (!ids.length) return gardees;
    const lignes = this.base.sql
      .prepare(`SELECT video, date, contenu FROM lecture WHERE video IN (${ids.map(() => '?').join(',')})`)
      .all(...ids);
    for (const { video, date, contenu } of lignes) {
      try {
        gardees[String(video)] = { date: Number(date), lecture: verifierLecture(JSON.parse(String(contenu))) };
      } catch {}
    }
    return gardees;
  }

  /** Remplace les lectures de ces vidéos en une fois. Le moteur revérifie chacune : une seule invalide refuse le lot. */
  garderLectures(lectures: unknown) {
    if (!lectures || typeof lectures !== 'object' || Array.isArray(lectures)) throw new Error('Lectures du Radar invalides');
    const entrees = Object.entries(lectures);
    verifierIds(entrees.map(([video]) => video));
    const verifiees = entrees.map(([video, l]) => [video, verifierLecture(l)] as const);
    const date = Date.now();
    const gardees: Record<string, LectureGardee> = {};
    this.base.transaction(() => {
      const ecrire = this.base.sql.prepare('INSERT OR REPLACE INTO lecture VALUES(?,?,?)');
      for (const [video, lecture] of verifiees) {
        ecrire.run(video, date, JSON.stringify(lecture));
        gardees[video] = { date, lecture };
      }
    });
    return gardees;
  }

  /** Textes lus sur TikTok et gardés, pour n'ouvrir chaque vidéo qu'une fois. Une ligne illisible est ignorée. */
  textes(ids: unknown) {
    verifierIds(ids);
    const gardes: Record<string, Texte> = {};
    if (!ids.length) return gardes;
    const lignes = this.base.sql.prepare(`SELECT video, contenu FROM texte WHERE video IN (${ids.map(() => '?').join(',')})`).all(...ids);
    for (const { video, contenu } of lignes) {
      try {
        gardes[String(video)] = verifierTexte(JSON.parse(String(contenu)));
      } catch {}
    }
    return gardes;
  }

  /** Garde le texte de ces vidéos. Le moteur le borne de nouveau : il vient d'une page extérieure. */
  garderTextes(textes: unknown) {
    if (!textes || typeof textes !== 'object' || Array.isArray(textes)) throw new Error('Textes du Radar invalides');
    const entrees = Object.entries(textes);
    verifierIds(entrees.map(([video]) => video));
    const verifies = entrees.map(([video, t]) => [video, JSON.stringify(verifierTexte(t))] as const);
    this.base.transaction(() => {
      const ecrire = this.base.sql.prepare('INSERT OR REPLACE INTO texte VALUES(?,?,?)');
      for (const [video, contenu] of verifies) ecrire.run(video, Date.now(), contenu);
    });
  }

  /** Heure à laquelle le Studio a reçu chaque vidéo pour la première fois. */
  apparitions(ids: unknown) {
    verifierIds(ids);
    const dates: Record<string, number> = {};
    if (!ids.length) return dates;
    for (const { video, date } of this.base.sql
      .prepare(`SELECT video, date FROM apparition WHERE video IN (${ids.map(() => '?').join(',')})`)
      .all(...ids))
      dates[String(video)] = Number(date);
    return dates;
  }

  /** Note la visite de maintenant et rend la précédente, ou null à la toute première. */
  visiter() {
    const db = this.base.sql;
    let precedente: number | null = null;
    this.base.transaction(() => {
      const ligne = db.prepare('SELECT date FROM visite WHERE id = 1').get();
      precedente = ligne ? Number(ligne.date) : null;
      db.prepare('INSERT OR REPLACE INTO visite VALUES(1, ?)').run(Date.now());
    });
    return precedente;
  }
}

function verifierIds(ids: unknown): asserts ids is string[] {
  if (!Array.isArray(ids) || ids.length > 300 || !ids.every(id)) throw new Error('Vidéos du Radar invalides');
}

export function traiterVeille(v: Veille | undefined, op: OperationVeille) {
  if (!v) throw new Error('Historique du Radar indisponible. Le classement reste consultable.');
  switch (op.nom) {
    case 'enregistrer':
      return v.enregistrer(...op.args);
    case 'historique':
      return v.historique(...op.args);
    case 'archive':
      return v.archive();
    case 'suivies':
      return v.suivies();
    case 'suivre':
      return v.suivre(...op.args);
    case 'analyses':
      return v.analyses(...op.args);
    case 'garderAnalyse':
      return v.garderAnalyse(...op.args);
    case 'lectures':
      return v.lectures(...op.args);
    case 'garderLectures':
      return v.garderLectures(...op.args);
    case 'textes':
      return v.textes(...op.args);
    case 'garderTextes':
      return v.garderTextes(...op.args);
    case 'apparitions':
      return v.apparitions(...op.args);
    case 'visiter':
      return v.visiter();
    default:
      throw new Error('Opération du Radar inconnue');
  }
}
