/* Ce qui doit être réglé avant le premier film : les comptes utiles et un dossier où écrire. */
import { besoinsDuFilm } from './accounts';
import { desktop } from './bureau.svelte';
import { production } from './production.svelte';
import { settings, storyWriter } from './settings.svelte';
import { type Site, siteName } from './tabs';

const CLE = 'comptes';

class Preparation {
  /** Comptes déjà vérifiés sur ce poste. Hors des sauvegardes : ailleurs, ils seraient à reconnecter. */
  private verifies = $state<Site[]>([]);
  /** L'utilisateur a choisi de commencer sans tout relier. */
  plusTard = $state(false);

  besoins = $derived(besoinsDuFilm(storyWriter(), settings.moteurVideo));
  comptes = $derived(this.besoins.filter(({ site }) => !this.pret(site)));
  /** Un dossier restauré d'une autre installation garde son nom, sans l'autorisation d'y écrire. */
  dossier = $derived(!!production.outDir && !production.outDir.id);
  reste = $derived([...this.comptes.map(({ site }) => siteName(site)), ...(this.dossier ? ['dossier des films'] : [])]);

  /** Comptes dont un contrôle a montré qu’il faut agir. Un compte pas encore vérifié n’est pas un problème. */
  aRegler = $derived(this.comptes.filter(({ site }) => production.conn[site] === 'bad'));

  /** Hors de l'app de bureau, aucun compte ne peut être relié : rien à demander. */
  get requise() {
    return desktop.disponible && this.reste.length > 0;
  }

  /** Une limite atteinte se règle en attendant : le compte est relié. Une panne ne dit rien, le dernier verdict vaut encore. */
  pret(site: Site) {
    const etat = production.conn[site];
    return etat === 'ok' || etat === 'limite' || (etat !== 'bad' && this.verifies.includes(site));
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
    const { comptes } = (await window.studio.stockage.lire(CLE)) as { comptes?: { verifies?: unknown; plusTard?: unknown } };
    this.verifies = Array.isArray(comptes?.verifies) ? comptes.verifies.filter((s) => Object.hasOwn(production.conn, s)) : [];
    this.plusTard = comptes?.plusTard === true;
  }

  /** Retient le dernier verdict de chaque compte, pour ne pas redemander une vérification à chaque ouverture. */
  retenir(conn: typeof production.conn) {
    const sites = (Object.keys(conn) as Site[]).filter(
      (s) => conn[s] === 'ok' || conn[s] === 'limite' || (conn[s] !== 'bad' && this.verifies.includes(s)),
    );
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

  reporter(plusTard: boolean) {
    this.plusTard = plusTard;
    this.enregistrer();
  }

  private enregistrer() {
    // Sans cette trace, le Studio redemande simplement la vérification au prochain lancement.
    void window.studio.stockage.ecrire({ [CLE]: { verifies: [...this.verifies], plusTard: this.plusTard } }).catch(() => {});
  }
}

export const preparation = new Preparation();
