import type { Base } from './base.ts';

export type Tentative = { id: string; projet: string; tache: string; revision: string };
export type Etat = 'attente' | 'preparation' | 'envoi' | 'verification' | 'incertaine' | 'reussite' | 'echec' | 'annulation';
export type Travail = Tentative & { etat: Etat; resultat: string | null };
export type Commande =
  | { type: 'inscrire'; id: string; agent: 'grok' | 'magi' | 'codex'; revision: string }
  | { type: 'ajouter'; demande: Tentative; remplacer?: string }
  | { type: 'annuler' | 'relire' | 'recuperer'; id: string };

// Le moteur ne confond jamais le nom affiché d'un film, l'identité de la scène et la tentative facturable.
class SceneInvalide extends Error {}
export class File {
  private base: Base;
  constructor(base: Base) {
    this.base = base;
    base.sql.exec(`
      CREATE TABLE IF NOT EXISTS tentatives(
        id TEXT PRIMARY KEY, projet TEXT NOT NULL, tache TEXT NOT NULL, revision TEXT NOT NULL,
        etat TEXT NOT NULL, resultat TEXT, courante INTEGER NOT NULL DEFAULT 1
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS courante_par_tache ON tentatives(projet,tache) WHERE courante=1;
      CREATE INDEX IF NOT EXISTS tentatives_pretes ON tentatives(courante)
        WHERE courante=1 AND etat IN ('attente','verification');
      UPDATE tentatives SET etat=CASE etat WHEN 'preparation' THEN 'attente' ELSE 'verification' END
        WHERE courante=1 AND etat IN ('preparation','envoi');
      CREATE TEMP TABLE a_relire(projet TEXT PRIMARY KEY) WITHOUT ROWID;
      CREATE TEMP TABLE demandes(projet TEXT, id TEXT, PRIMARY KEY(projet,id)) WITHOUT ROWID;
      CREATE INDEX temp.par_demande ON demandes(id);
      INSERT INTO a_relire SELECT cle FROM projets WHERE magasin='pkgs';
    `);
    // Le moteur est le seul écrivain. Un rollback annule aussi l'invalidation, y compris pendant une restauration.
    for (const action of ['INSERT', 'UPDATE', 'DELETE']) {
      const ligne = action === 'DELETE' ? 'OLD' : 'NEW';
      base.sql.exec(`CREATE TEMP TRIGGER relire_${action} AFTER ${action} ON main.projets
        WHEN ${ligne}.magasin IN ('pkgs','state')
        BEGIN INSERT INTO a_relire VALUES(${ligne}.cle) ON CONFLICT DO NOTHING; END`);
    }
  }
  lire(id: string) {
    return this.base.sql.prepare('SELECT id,projet,tache,revision,etat,resultat FROM tentatives WHERE id=?').get(id) as Travail | undefined;
  }
  // Le Studio enregistre la demande sur la scène avant de la confier à la liaison.
  // Une demande importée ou déjà exécutée ne peut pas déclencher un nouvel envoi.
  private retrouver(id: string, agent: string): { projet: string; tache: string } {
    // Ne développer les tâches que des films modifiés depuis la dernière vérification.
    // Les candidats ne font jamais foi : vérifier toutes les scènes correspondantes ci-dessous.
    this.base.sql.exec(`
      DELETE FROM demandes WHERE projet IN (SELECT projet FROM a_relire);
      INSERT OR IGNORE INTO demandes
      SELECT s.cle,json_extract(job.value,'$.request.id')
        FROM a_relire a CROSS JOIN projets p CROSS JOIN projets s,
             json_each(json_extract(s.valeur,'$'),'$.jobs') job
       WHERE p.magasin='pkgs' AND p.cle=a.projet AND s.magasin='state' AND s.cle=a.projet
         AND job.type='object' AND json_type(job.value,'$.request.id')='text';
      DELETE FROM a_relire;
    `);
    const correspondances = this.base.sql
      .prepare(`
      SELECT s.cle AS projet, job.key AS tache, json_extract(json_extract(s.valeur,'$'),'$.imagesApproved') AS validation
        FROM projets s JOIN projets p ON p.magasin='pkgs' AND p.cle=s.cle,
             json_each(json_extract(s.valeur,'$'),'$.jobs') AS job
       WHERE s.magasin='state' AND s.cle IN (SELECT projet FROM demandes WHERE id=?)
         AND job.type='object' AND json_extract(job.value,'$.request.id')=?
         AND json_extract(job.value,'$.st')='run' AND json_extract(job.value,'$.sent')>0
         AND json_extract(job.value,'$.request.tab') IS NULL
    `)
      .all(id, id);
    const ligne = correspondances[0];
    if (correspondances.length !== 1 || typeof ligne?.projet !== 'string' || typeof ligne.tache !== 'string')
      throw new SceneInvalide('Demande sans scène active');
    if (
      agent !== 'codex'
        ? !/^vid:\d+$/.test(ligne.tache) || ligne.validation !== 1
        : !/^(?:mini(?::[23])?|img:\d+|char:.+)$/.test(ligne.tache)
    )
      throw new SceneInvalide('Vérifie le service et la validation des images.');
    return { projet: ligne.projet, tache: ligne.tache };
  }

  commande(c: Commande, courant?: string) {
    if (c.type === 'relire') return { valeur: this.lire(c.id), annuler: false };
    return this.base.transaction(() => {
      let valeur: Travail | undefined;
      try {
        valeur = this.appliquer(c);
      } catch (e) {
        if (e instanceof SceneInvalide) throw new Error(e.message);
        throw e;
      }
      return { valeur, annuler: !!courant && this.lire(courant)?.etat === 'annulation' };
    });
  }

  private appliquer(c: Commande) {
    const db = this.base.sql;
    if (c.type === 'ajouter' || c.type === 'inscrire') {
      const { id, projet, tache, revision } =
        c.type === 'ajouter' ? c.demande : { id: c.id, revision: c.revision, ...this.retrouver(c.id, c.agent) };
      const ancienne = this.lire(id);
      if (ancienne) {
        if (c.type === 'inscrire') throw new Error('Demande déjà enregistrée. Récupère la copie locale.');
        if (ancienne.projet !== projet || ancienne.tache !== tache || ancienne.revision !== revision)
          throw new Error('Tentative déjà attribuée');
        return ancienne;
      }
      // Un nouvel envoi exige la désignation explicite de la tentative remplacée, même après une panne.
      const active = db.prepare('SELECT id,etat FROM tentatives WHERE projet=? AND tache=? AND courante=1').get(projet, tache);
      // Pendant la transition la nouvelle demande enregistrée sur la scène fait foi.
      if (c.type === 'inscrire' && active && ['attente', 'preparation', 'envoi', 'verification'].includes(String(active.etat)))
        throw new Error('Une demande est déjà en cours.');
      if (c.type === 'ajouter' && active?.id !== c.remplacer) throw new Error('Vérifie la tentative précédente avant de relancer.');
      if (active)
        db.prepare(
          `UPDATE tentatives SET courante=0,etat=CASE WHEN etat IN ('attente','preparation','envoi','verification') THEN 'annulation' ELSE etat END WHERE id=?`,
        ).run(active.id);
      db.prepare("INSERT INTO tentatives(id,projet,tache,revision,etat) VALUES (?,?,?,?,'attente')").run(id, projet, tache, revision);
      return this.lire(id);
    }
    if (c.type === 'annuler')
      db.prepare("UPDATE tentatives SET etat='annulation' WHERE id=? AND etat IN ('attente','preparation','envoi','verification')").run(
        c.id,
      );
    if (c.type === 'recuperer')
      db.prepare("UPDATE tentatives SET etat='verification' WHERE id=? AND courante=1 AND etat='incertaine'").run(c.id);
    return this.lire(c.id);
  }

  // Les reprises sont pilotées par Service. Ne pas bloquer les autres lectures pendant cinq secondes.
  private transition<T>(f: () => T) {
    const db = this.base.sql;
    db.exec('PRAGMA busy_timeout=50');
    try {
      return this.base.transaction(f);
    } finally {
      db.exec('PRAGMA busy_timeout=5000');
    }
  }

  reserver(avec?: string) {
    return this.transition(() => {
      const premier = this.base.sql
        .prepare(`SELECT id FROM tentatives WHERE courante=1 AND etat IN ('attente','verification')
          AND (? IS NULL OR (projet=? AND revision GLOB 'acp:duo:*' AND etat='attente'))
          ORDER BY rowid LIMIT 1`)
        .get(avec ?? null, avec ?? null);
      if (!premier) return;
      const id = String(premier.id);
      this.base.sql.prepare("UPDATE tentatives SET etat='preparation' WHERE id=? AND etat='attente'").run(id);
      return this.lire(id);
    });
  }

  // La transition vers « envoi » doit être durable AVANT de rendre la main à l'agent.
  suite(t: Travail, resultat?: string) {
    return this.transition(() => {
      const actuel = this.lire(t.id);
      if (!actuel || actuel.etat !== t.etat || actuel.revision !== t.revision) return;
      return this.terminer(t, resultat);
    });
  }

  private terminer(t: Travail, resultat?: string) {
    if (t.etat === 'preparation' && /^(acp|magi):/.test(t.revision)) {
      // La scène a pu être retirée pendant l'attente derrière un autre film.
      try {
        const actuelle = this.retrouver(t.id, t.tache.startsWith('vid:') ? 'grok' : 'codex');
        if (actuelle.projet !== t.projet || actuelle.tache !== t.tache) resultat = undefined;
      } catch (e) {
        if (!(e instanceof SceneInvalide)) throw e;
        resultat = undefined;
      }
    }
    const etat =
      t.etat === 'preparation'
        ? resultat
          ? 'envoi'
          : 'echec'
        : resultat
          ? 'reussite'
          : t.etat === 'envoi'
            ? 'verification'
            : 'incertaine';
    const miseAJour = this.base.sql.prepare(`UPDATE tentatives SET etat=?,resultat=?
      WHERE id=? AND projet=? AND tache=? AND revision=? AND etat=? AND courante=1`);
    const { changes } = miseAJour.run(etat, etat === 'reussite' ? (resultat ?? null) : null, t.id, t.projet, t.tache, t.revision, t.etat);
    return changes ? this.lire(t.id) : undefined;
  }
}
