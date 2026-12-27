import { type Catalogue, type FicheFilm, ficheBrouillon, ficheFilm } from '../../../src/lib/catalogue.ts';
import type { Magasin } from '../../../src/lib/platform/projets.ts';
import type { Base } from './base.ts';

// Les fiches se reconstruisent à la demande. Seule la bibliothèque les invalide, après COMMIT.
export class IndexProjets {
  private films = new Map<string, FicheFilm>();
  private brouillons = new Map<string, ReturnType<typeof ficheBrouillon>>();
  private readonly sorties;
  private readonly lire;
  private readonly sources;
  private readonly scenarios;
  constructor(base: Base) {
    const db = base.sql;
    this.lire = db.prepare('SELECT valeur FROM projets WHERE magasin=? AND cle=?');
    this.sorties = db.prepare("SELECT cle FROM projets WHERE magasin='media' AND cle>=? AND cle<? ORDER BY cle");
    this.sources = db.prepare("SELECT cle FROM projets WHERE magasin='state' AND cle GLOB 'draft:*' ORDER BY cle");
    this.scenarios = db.prepare("SELECT cle FROM projets WHERE magasin='pkgs' ORDER BY cle");
  }
  invalider(m: Magasin, cle: string) {
    if (m === 'media') this.films.delete(cle.split(':')[0]);
    else if (m === 'pkgs') this.films.delete(cle);
    else {
      const k = cle.replace(/^__name:/, '');
      if (k.startsWith('draft:')) this.brouillons.delete(k);
      else this.films.delete(k.replace(/^pkg:/, ''));
    }
  }
  private valeur(m: Magasin, cle: string) {
    const row = this.lire.get(m, cle);
    return row && JSON.parse(JSON.parse(String(row.valeur)));
  }
  private film(id: string) {
    let fiche = this.films.get(id);
    if (!fiche) {
      const p = this.valeur('pkgs', id);
      if (!p) return;
      const sorties = this.sorties.all(`${id}:`, `${id};`).map((r) => String(r.cle).slice(id.length + 1));
      fiche = ficheFilm(p, this.valeur('state', id), sorties, this.valeur('state', `__name:pkg:${id}`), (out) => {
        const row = this.lire.get('media', `${id}:${out}`);
        if (!row) return;
        try {
          const ref = JSON.parse(String(row.valeur)).id;
          if (typeof ref === 'string' && /^[a-f0-9]{64}$/.test(ref)) return ref;
        } catch {}
      });
      this.films.set(id, fiche);
    }
    return fiche;
  }
  catalogue(ids?: string[]): Catalogue {
    if (
      ids !== undefined &&
      (!Array.isArray(ids) || ids.length > 500 || ids.some((id) => typeof id !== 'string' || !id || id.includes(':') || id.includes('\0')))
    )
      throw new Error('Film inconnu.');
    const resultat: Catalogue = { films: [], brouillons: [], partagees: [] };
    for (const id of ids ?? this.scenarios.all().map((r) => String(r.cle))) {
      const f = this.film(id);
      if (f) resultat.films.push(f);
    }
    if (ids) return resultat;
    resultat.partagees = this.sorties
      .all('char:', 'char;')
      .map((r) => String(r.cle))
      .filter((c) => /^char:[^:]+$/.test(c));
    for (const { cle } of this.sources.all()) {
      const k = String(cle);
      if (k.endsWith(':video')) continue;
      let fiche = this.brouillons.get(k);
      if (!fiche) {
        const d = this.valeur('state', k);
        if (!d?.id) continue;
        fiche = ficheBrouillon(k, d, this.valeur('state', `__name:${k}`));
        this.brouillons.set(k, fiche);
      }
      resultat.brouillons.push(fiche);
    }
    return resultat;
  }
}
