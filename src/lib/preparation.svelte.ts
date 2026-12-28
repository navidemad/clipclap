/* Ce qui doit être réglé avant le premier film : les comptes utiles et un dossier où écrire. */
import { besoinsDuFilm, compteAbsent } from './accounts';
import { desktop } from './bureau.svelte';
import { production } from './production.svelte';
import { settings, storyWriter } from './settings.svelte';
import type { Site } from './tabs';

const CLE = 'comptes';

class Preparation {
  /** Comptes déjà vérifiés sur ce poste. Hors des sauvegardes : ailleurs, ils seraient à reconnecter. */
  private verifies = $state<Site[]>([]);

  besoins = $derived(besoinsDuFilm(storyWriter(), settings.moteurVideo));
  comptes = $derived(this.besoins.filter(({ site }) => !this.pret(site)));
  /** Un dossier restauré d'une autre installation garde son nom, sans l'autorisation d'y écrire. */
  dossier = $derived(!!production.outDir && !production.outDir.id);

  /** Comptes dont un contrôle a montré qu’il faut agir. Un compte pas encore vérifié n’est pas un problème. */
  aRegler = $derived(this.besoins.filter(({ site }) => production.conn[site] === 'bad'));

  /**
   * Un nouveau film attend la préparation. Les films commencés restent ouverts, quel que soit l’état des comptes.
   * Hors de l'app de bureau, aucun compte ne peut être relié : rien à demander.
   */
  get bloque() {
    return desktop.disponible && (this.comptes.length > 0 || this.dossier);
  }

  /** Une limite atteinte se règle en attendant : le compte est relié. Une panne ne dit rien, le dernier verdict vaut encore. */
  pret(site: Site) {
    const etat = production.conn[site];
    return etat === 'ok' || etat === 'limite' || (this.verifies.includes(site) && !compteAbsent(etat, production.raisons[site]));
  }

  /** La connexion se termine dans une autre fenêtre : revenir dans le Studio suffit à la vérifier. */
  async auRetour() {
    const site = (agent: (typeof desktop.attentes)[number]): Site => (agent === 'codex' ? 'gpt' : agent);
    const attentes = [...desktop.attentes];
    if (!attentes.length) return;
    // Reconnecter un compte déjà à sa limite sert à en changer : la même limite dit que ce n’est pas encore fait.
    const limites = attentes.filter((agent) => production.conn[site(agent)] === 'limite');
    // Une autre connexion remplace la précédente : le dernier contrôle réussi ne vaut plus.
    await production.checkConnections(attentes.map(site), true);
    for (const agent of attentes) {
      const etat = production.conn[site(agent)];
      if (etat === 'ok' || (etat === 'limite' && !limites.includes(agent))) desktop.relie(agent);
    }
  }

  async charger() {
    const { comptes } = (await window.studio.stockage.lire(CLE)) as { comptes?: { verifies?: unknown } };
    const connus: Site[] = Array.isArray(comptes?.verifies) ? comptes.verifies.filter((s) => Object.hasOwn(production.conn, s)) : [];
    // Une clé vérifiée pour Magi 2, qui n’est plus proposé, vaut pour Happy Wan : c’est la même.
    this.verifies = [...new Set(connus.map((s) => (s === 'magi' ? 'wan' : s)))];
  }

  /** Retient le dernier verdict de chaque compte, pour ne pas redemander une vérification à chaque ouverture. */
  retenir(conn: typeof production.conn) {
    const sites = (Object.keys(conn) as Site[]).filter((s) => this.pret(s));
    if (sites.join() === this.verifies.join()) return;
    this.verifies = sites;
    this.enregistrer();
  }

  /** Une clé effacée ne vaut plus, même si elle marchait. */
  oublier(...sites: Site[]) {
    for (const site of sites) production.conn[site] = 'unknown';
    this.verifies = this.verifies.filter((s) => !sites.includes(s));
    this.enregistrer();
  }

  private enregistrer() {
    // Sans cette trace, le Studio redemande simplement la vérification au prochain lancement.
    void window.studio.stockage.ecrire({ [CLE]: { verifies: [...this.verifies] } }).catch(() => {});
  }
}

export const preparation = new Preparation();
