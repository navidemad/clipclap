import { createHash } from 'node:crypto';
import { type IpcMainInvokeEvent, WebContentsView } from 'electron';
import {
  type Avancement,
  limiteVideos,
  montants,
  montantValide,
  type OrdreProduction,
  type Reprise,
  type TravailProduction,
} from '../../../src/lib/platform/travaux.ts';
import type { Moteur } from './supervision.ts';

const PAGE = 'studio://app/atelier.html';
type Traitement = {
  reprises?: Reprise[];
  ordre: OrdreProduction;
  suivi: TravailProduction;
  vue?: WebContentsView;
  alarme?: NodeJS.Timeout;
  demarre?: boolean;
};

// Une autorisation explicite par film et révision. L’atelier ne lance qu’un film à la fois.
// Après un arrêt brutal, seules les tentatives du registre SQLite sont réconciliées. Ne pas rejouer les ordres.
export class Atelier {
  private file: Traitement[] = [];
  private ferme = false;
  constructor(
    private moteur: Moteur,
    private preload: string,
    private informer: (s: TravailProduction) => void,
  ) {}
  get actif() {
    return this.file.length > 0;
  }
  get deuxImages() {
    const t = this.file[0];
    const action = t?.ordre.action;
    return t?.suivi.etat === 'actif' && 'etape' in action && action.deuxImages === true;
  }
  get anticiper() {
    const action = this.file[0]?.ordre.action;
    return this.deuxImages && 'etape' in action && action.anticiper === true;
  }
  get reprises() {
    return this.file[0]?.reprises;
  }
  /** Moteur dont le créateur a accepté le prix pour l'ordre en cours. Un accord en crédits ne vaut rien en dollars. */
  get paiementConfirme() {
    const t = this.file[0];
    if (t?.suivi.etat !== 'actif') return undefined;
    const { action: a, prix } = t.ordre;
    return ('etape' in a ? a.etape === 3 : !a.recuperer && a.tache.startsWith('vid:')) ? prix?.moteur : undefined;
  }
  get projet() {
    return this.file[0]?.ordre.projet;
  }
  liste() {
    return this.file.map((t) => t.suivi);
  }
  occupe(projet: string) {
    return this.file.some((t) => t.ordre.projet === projet);
  }
  autorise(e: IpcMainInvokeEvent) {
    const wc = this.file[0]?.vue?.webContents;
    return wc && !wc.isDestroyed() && e.sender === wc && e.senderFrame === wc.mainFrame && e.senderFrame.url === PAGE;
  }
  async revision(projet: string) {
    if (typeof projet !== 'string' || !projet || projet.includes(':') || projet.length > 256) throw new Error('Film inconnu.');
    const lire = (m: 'pkgs' | 'state') => this.moteur.projets({ nom: 'lire', args: [m, projet] });
    const [film, etat] = await Promise.all([lire('pkgs'), lire('state')]);
    if (!film) throw new Error('Film introuvable.');
    return createHash('sha256')
      .update(JSON.stringify([film, etat]))
      .digest('hex');
  }
  async lancer(ordre: OrdreProduction) {
    const { projet, action, revision, prix } = ordre;
    if (
      'reprises' in ordre ||
      !action ||
      typeof action !== 'object' ||
      ('etape' in action
        ? ![1, 2, 3, 4].includes(action.etape)
        : typeof action.recuperer !== 'boolean' ||
          typeof action.tache !== 'string' ||
          !/^(mini(?::[23])?|char:.+|(?:vid|img):\d+)$/.test(action.tache))
    )
      throw new Error('Étape inconnue.');
    if ('anticiper' in action && (!('etape' in action) || action.etape !== 2 || action.deuxImages !== true || action.anticiper !== true))
      throw new Error('Lot d’images invalide.');
    if ('deuxImages' in action && (action.deuxImages !== true || !('etape' in action) || action.etape === 3 || prix !== undefined))
      throw new Error('Lot d’images invalide.');
    if (
      prix !== undefined &&
      (!['wan', 'magi', 'seedance'].includes(prix?.moteur) ||
        !['480p', '720p'].includes(prix.definition) ||
        (prix.simultanees !== undefined && prix.simultanees !== limiteVideos(prix)) ||
        !montants(prix) ||
        (prix.simultanees === 4 && (!('etape' in action) || action.etape !== 3 || Object.keys(montants(prix)).length < 4)) ||
        (prix.decors !== undefined &&
          (prix.moteur !== 'wan' ||
            !('etape' in action) ||
            action.etape !== 3 ||
            !prix.decors ||
            typeof prix.decors !== 'object' ||
            Array.isArray(prix.decors) ||
            Object.entries(prix.decors).some(
              ([id, accord]) => !Object.hasOwn(montants(prix), id) || typeof accord !== 'string' || !/^[a-f0-9]{64}$/.test(accord),
            ))) ||
        Object.entries(montants(prix)).some(([t, montant]) => !/^vid:\d+$/.test(t) || !montantValide(prix.moteur, montant)))
    )
      throw new Error('Prix non confirmé.');
    if ((await this.revision(projet)) !== revision) throw new Error('Le film a changé. Rouvre-le avant de continuer.');
    this.ajouter(ordre);
  }
  async reprendre(projet?: string) {
    if (this.ferme) return;
    const lignes = (await this.moteur.projets({ nom: 'reprises', args: [projet] }).catch(() => undefined)) as Reprise[] | undefined;
    if (!lignes?.length) return;
    const films = new Map<string, Reprise[]>();
    for (const r of lignes) {
      if (!/^(?:acp:(?:duo:)?|magi:)[0-9a-f]{64}$/.test(r.revision)) continue;
      const lot = films.get(r.projet) ?? [];
      lot.push(r);
      films.set(r.projet, lot);
    }
    for (const [projet, reprises] of films) {
      if (this.ferme || this.file.length >= 10) return;
      if (this.occupe(projet)) continue;
      try {
        const revision = await this.revision(projet);
        this.ajouter({ projet, revision, action: { tache: reprises[0].tache, recuperer: true } }, reprises);
      } catch {
        // Film supprimé ou réservé entre-temps. La récupération manuelle reste disponible.
      }
    }
  }
  private ajouter(ordre: OrdreProduction, reprises?: Reprise[]) {
    const { projet } = ordre;
    if (this.ferme || this.occupe(projet) || this.file.length >= 10)
      throw new Error('Une production est déjà en cours. Consulte les projets.');
    const t: Traitement = { ordre, reprises, suivi: { projet, etat: 'attente' } };
    this.file.push(t);
    this.informer(t.suivi);
    if (this.file.length === 1) void this.avancer(t);
  }
  private async avancer(t: Traitement) {
    try {
      if ((await this.revision(t.ordre.projet)) !== t.ordre.revision) throw new Error('Révision modifiée');
      if (this.file[0] !== t || this.ferme) return;
      t.vue = new WebContentsView({
        webPreferences: {
          preload: this.preload,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          backgroundThrottling: false,
        },
      });
      const wc = t.vue.webContents;
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
      wc.on('will-navigate', (e) => e.preventDefault());
      const panne = () => this.terminer(t, 'Production interrompue. Vérifie la copie locale avant de relancer.', true);
      wc.once('render-process-gone', panne);
      wc.once('destroyed', panne);
      t.alarme = setTimeout(panne, 30000);
      await wc.loadURL(PAGE);
    } catch {
      this.terminer(t, 'Le film ou le moteur a changé. Rouvre le film.', true);
    }
  }
  debut() {
    const t = this.file[0];
    if (!t || t.demarre || t.suivi.etat !== 'attente') throw new Error('Démarrage refusé.');
    clearTimeout(t.alarme);
    t.demarre = true;
    t.suivi.etat = 'actif';
    this.informer(t.suivi);
    return t.reprises ? { projet: t.ordre.projet, reprises: t.reprises } : t.ordre;
  }
  progres(progres: Avancement) {
    const t = this.file[0];
    if (!t) return;
    t.suivi.progres = progres;
    this.informer(t.suivi);
  }
  arreter(projet: string, immediat: boolean) {
    const t = this.file.find((x) => x.ordre.projet === projet);
    if (!t) return;
    if (!t.demarre || !t.vue) return this.terminer(t, 'Production arrêtée.', false);
    if (t.suivi.etat === 'arret') return;
    t.suivi.etat = immediat ? 'arret' : 'pause';
    t.vue.webContents.send('studio:interruption', immediat);
    if (immediat) t.alarme = setTimeout(() => this.terminer(t, 'Arrêt forcé. Vérifie les prises du film.', true), 15000);
    this.informer(t.suivi);
  }
  fin(message: string, erreur: boolean) {
    const t = this.file[0];
    if (t) this.terminer(t, message.slice(0, 600), erreur);
  }
  private terminer(t: Traitement, message: string, erreur: boolean) {
    const i = this.file.indexOf(t);
    if (i < 0) return;
    this.file.splice(i, 1);
    clearTimeout(t.alarme);
    const wc = t.vue?.webContents;
    if (wc && !wc.isDestroyed())
      setImmediate(() => {
        if (!wc.isDestroyed()) wc.close();
      });
    this.informer({ projet: t.ordre.projet, etat: 'termine', message, erreur });
    // Une seule vérification après un envoi interrompu. Ni arrêt volontaire, ni boucle après une collecte.
    const action = t.ordre.action;
    if (erreur && t.suivi.etat === 'actif' && !t.reprises && ('etape' in action || !action.recuperer)) void this.reprendre(t.ordre.projet);
    if (!i && this.file.length && !this.ferme) void this.avancer(this.file[0]);
  }
  fermer() {
    this.ferme = true;
    for (const t of [...this.file]) this.terminer(t, 'Production arrêtée.', false);
  }
}
