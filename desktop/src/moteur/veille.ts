import { type Radar, verifierRadar } from '../../../src/lib/radar.ts';
import type { Base } from './base.ts';

// Historique du Radar, dans radar.sqlite : séparé des films, il ne gonfle ni les sauvegardes ni leur restauration
// (docs/architecture/radar/03-historique.md). Un compteur n'est jamais écrasé : chaque relevé ajoute un point.
export type Point = [releve: number, vues: number];
export type OperationVeille =
  | { nom: 'enregistrer'; args: [Radar] }
  | { nom: 'historique'; args: [string[]] }
  | { nom: 'suivies'; args: [] }
  | { nom: 'suivre'; args: [string, boolean] };

const CONSERVATION = 30 * 86400000;
const MAX_SUIVIES = 500;
const id = (v: unknown): v is string => typeof v === 'string' && /^\d{15,22}$/.test(v);

export class Veille {
  constructor(private base: Base) {
    base.transaction(() =>
      base.sql.exec(`
        CREATE TABLE IF NOT EXISTS mesure(video TEXT NOT NULL, releve INTEGER NOT NULL, vues INTEGER NOT NULL, PRIMARY KEY(video, releve)) STRICT, WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS suivi(video TEXT PRIMARY KEY, ajout INTEGER NOT NULL) STRICT;
        PRAGMA user_version=1;
      `),
    );
  }

  /** Garde le relevé et le point précédent qu'il cite, puis oublie les mesures de plus de 30 jours. */
  enregistrer(data: Radar) {
    verifierRadar(data);
    const db = this.base.sql;
    this.base.transaction(() => {
      // Une mesure déjà connue reste telle quelle : deux sources ne s'additionnent pas.
      const ajouter = db.prepare('INSERT OR IGNORE INTO mesure VALUES(?,?,?)');
      for (const x of data.rows) {
        ajouter.run(x.video, Date.parse(x.releve), x.vues);
        if (x.depuis && x.avant !== undefined) ajouter.run(x.video, Date.parse(x.depuis), x.avant);
      }
      db.prepare('DELETE FROM mesure WHERE releve < ?').run(Date.parse(data.date) - CONSERVATION);
    });
  }

  historique(ids: unknown) {
    if (!Array.isArray(ids) || ids.length > 300 || !ids.every(id)) throw new Error('Vidéos du Radar invalides');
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
      if (Number(db.prepare('SELECT count(*) AS n FROM suivi').get()?.n) >= MAX_SUIVIES)
        throw new Error('Tu suis déjà 500 vidéos. Retire celles qui ne t’intéressent plus.');
      db.prepare('INSERT OR IGNORE INTO suivi VALUES(?,?)').run(video, Date.now());
    });
  }
}

export function traiterVeille(v: Veille | undefined, op: OperationVeille) {
  if (!v) throw new Error('Historique du Radar indisponible. Le classement reste consultable.');
  switch (op.nom) {
    case 'enregistrer':
      return v.enregistrer(...op.args);
    case 'historique':
      return v.historique(...op.args);
    case 'suivies':
      return v.suivies();
    case 'suivre':
      return v.suivre(...op.args);
    default:
      throw new Error('Opération du Radar inconnue');
  }
}
