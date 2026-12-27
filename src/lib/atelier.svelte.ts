/* Le studio de miniatures : le titre posé sur une image (libre ou dans un film) et les réglages de l’affiche d’un film.
   Le travail vit ici, pas dans l’écran : quitter la page n’arrête ni une création ni une saisie. */
import { acp } from './acp';
import { desktop } from './bureau.svelte';
import { commit, get, put } from './db';
import type { MediaProgress } from './mediaProgress';
import { parseOverlay, validOverlay } from './overlay';
import { enregistrer } from './platform/fichiers';
import { production } from './production.svelte';
import { chatgptTask } from './settings.svelte';
import {
  CALQUES,
  type Calque,
  type Cover,
  coverError,
  coverFilename,
  coverSettings,
  lireAtelier,
  renduChoisi,
  rendus,
  type Thumbnail,
  validCover,
} from './thumbnail';
import { localCover, previewTitle, reduire } from './thumbnailRender';

const DELAI = 500;

export class Atelier {
  cover = $state<Cover>(coverSettings({ title: '', part: '1', style: 'ice' }));
  ambiance = $state('');
  image = $state.raw<Blob>();
  /** Calques reçus, à leur place : Cinéma, Pop, Mystère. */
  protected recus = $state.raw<(Calque | undefined)[]>([]);
  /** Un calque est dessiné pour un nombre de mots : il disparaît avec un autre titre et revient avec le bon. */
  calques = $derived(this.recus.filter((c): c is Calque => !!c && validOverlay(c.overlay, this.cover.title)));
  manquants = $derived(CALQUES.filter((nom) => !this.calques.some((c) => c.nom === nom)));
  versions = $derived(rendus(this.cover, this.calques));
  choisie = $derived(renduChoisi(this.cover, this.versions));
  invalide = $derived(coverError(this.cover));
  live = $state<MediaProgress>();
  /** Enregistrement d’un fichier en cours. */
  occupe = $state(false);
  erreur = $state('');
  message = $state('');
  private requete?: AbortController;
  private minuterie?: ReturnType<typeof setTimeout>;

  /** Après chaque réglage. L’écriture attend la fin de la frappe. */
  changer() {
    this.erreur = this.message = '';
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => void this.garder(), DELAI);
  }
  /** Un réglage attend encore son écriture. */
  get enAttente() {
    return this.minuterie !== undefined;
  }
  async garder() {
    clearTimeout(this.minuterie);
    this.minuterie = undefined;
    return true;
  }
  /** L’ambiance d’un calque n’est pas un réglage du film : seul le studio libre la retient. */
  noter() {
    this.erreur = this.message = '';
  }
  regler(changement: Partial<Cover>) {
    Object.assign(this.cover, changement);
    this.changer();
  }
  /** Le titre vient de changer : un calque prévu pour un autre nombre de mots ne peut plus l’écrire. */
  titrer() {
    if (this.cover.overlay && !validOverlay(this.cover.overlay, this.cover.title)) this.cover.overlay = undefined;
  }
  choisir(cle: string) {
    const rendu = this.versions.find((r) => r.cle === cle);
    if (rendu) this.regler({ style: rendu.cover.style, overlay: rendu.cover.overlay });
  }
  async choisirImage(image?: Blob) {
    this.erreur = this.message = '';
    try {
      if (!image) throw new Error();
      (await createImageBitmap(image)).close();
      this.image = image;
      return true;
    } catch {
      this.erreur = 'Image illisible. Choisis une autre image.';
    }
  }

  arreter() {
    this.requete?.abort();
  }
  /** Trois demandes en parallèle, ou seulement celles des calques manquants. Le choix en cours ne bouge jamais. */
  async creerCalques(reprise = false) {
    if (this.live || !validCover(this.cover)) return;
    this.requete = new AbortController();
    const { signal } = this.requete;
    const titre = this.cover.title.trim();
    const cibles = reprise ? this.manquants : CALQUES;
    const place = (nom: string) => CALQUES.indexOf(nom);
    this.erreur = this.message = '';
    this.live = {
      title: reprise ? `Création · ${cibles.join(' et ')}` : 'Création des 3 calques',
      stage: 'Préparation du titre…',
      id: 'overlay',
      since: Date.now(),
    };
    const dire = (stage: string) => {
      if (this.live) this.live.stage = stage;
    };
    try {
      const consigne = await fetch('/prompt-calque.txt', { signal });
      if (!consigne.ok) throw new Error('Consigne introuvable. Redémarre ClipClap.');
      const [base, ...directions] = (await consigne.text()).split(/\r?\n---\r?\n/);
      if (directions.length !== CALQUES.length) throw new Error('Consigne incomplète. Redémarre ClipClap.');
      const donnees = JSON.stringify({ mots: titre.split(/\s+/u), ambiance: this.ambiance.trim() });
      const images = this.image ? [await reduire(this.image)] : [];
      const { agent, writing } = chatgptTask('adaptationWriter');
      dire('Connexion à ChatGPT…');
      let finies = 0;
      let recues = 0;
      const lot = await Promise.allSettled(
        cibles.map(async (nom) => {
          try {
            const text = [base, directions[place(nom)], donnees].join('\n');
            const started = () => {
              if (!finies) dire('ChatGPT dessine les calques…');
            };
            const { data, cut } = await acp(agent, { text, writing, images }, { signal, started });
            signal.throwIfAborted();
            const overlay = parseOverlay(cut ? '' : data, titre);
            // La première réussite remplace le lot précédent. Le dessin choisi reste appliqué.
            const suite = recues || reprise ? [...this.recus] : [];
            recues++;
            suite[place(nom)] = { nom, overlay };
            this.recus = suite;
            void this.garder();
          } finally {
            finies++;
            dire(`Demandes terminées · ${finies} sur ${cibles.length}`);
          }
        }),
      );
      signal.throwIfAborted();
      const echec = lot.find((r) => r.status === 'rejected');
      if (echec)
        this.erreur = recues
          ? 'ChatGPT n’a pas pu créer tous les calques. Tu peux relancer ceux qui manquent.'
          : echec.reason?.message || 'Création impossible. Réessaie.';
    } catch (e) {
      if (signal.aborted) this.message = 'Création arrêtée. Tu gardes ton rendu et les calques reçus.';
      else this.erreur = e instanceof Error ? e.message : 'Création impossible. Réessaie.';
    } finally {
      this.live = undefined;
    }
  }

  /** L’affiche complète, ou le calque seul sur fond transparent. */
  dessiner(calque = false) {
    const cover = $state.snapshot(this.cover) as Cover;
    return calque ? previewTitle(cover) : localCover(cover, this.image);
  }
  async exporter(calque = false) {
    if (this.occupe) return;
    this.erreur = this.invalide || (calque || this.image ? '' : 'Choisis d’abord une image.');
    this.message = '';
    if (this.erreur) return;
    this.occupe = true;
    try {
      const nom = coverFilename(this.cover);
      const fichier = await enregistrer(await this.dessiner(calque), calque ? nom.replace(/^Miniature/, 'Calque') : nom, 'uniquify');
      this.message = `${fichier.nom} enregistré dans Téléchargements.`;
    } catch {
      this.erreur = 'Export impossible. Vérifie le dossier Téléchargements.';
    } finally {
      this.occupe = false;
    }
  }
}

const CLE = '__atelier';
const FOND = `${CLE}:fond`;

/** Le studio ouvert depuis la barre latérale, sans film. Son travail se retrouve au prochain lancement. */
class AtelierLibre extends Atelier {
  pret = $state(false);
  series = $state.raw<Cover[]>([]);
  private lecture?: Promise<void>;

  charger() {
    this.lecture ??= Promise.all([get('state', CLE), get<Blob>('media', FOND).catch(() => undefined), get<Cover[]>('state', '__covers')])
      .then(([travail, fond, series]) => {
        const { cover, ambiance, calques } = lireAtelier(travail);
        if (cover) this.cover = cover;
        this.ambiance = ambiance;
        this.recus = CALQUES.map((nom) => calques.find((c) => c.nom === nom));
        this.image = fond;
        this.series = series ?? [];
        this.pret = true;
      })
      .catch(() => {
        this.lecture = undefined;
        this.erreur = 'Studio indisponible. Quitte cette page puis reviens.';
      });
    return this.lecture;
  }
  override noter() {
    this.changer();
  }
  override async garder() {
    await super.garder();
    if (!this.pret) return false;
    try {
      await put('state', CLE, $state.snapshot({ cover: this.cover, ambiance: this.ambiance, calques: this.recus.filter(Boolean) }));
      return true;
    } catch {
      this.erreur = 'Travail non enregistré. Vérifie l’espace libre avant de fermer ClipClap.';
      return false;
    }
  }
  override async choisirImage(image?: Blob) {
    if (!(await super.choisirImage(image)) || !image) return;
    try {
      await commit([['media', FOND, image]]);
      return true;
    } catch {
      this.erreur = 'Image non enregistrée. Vérifie l’espace libre : elle disparaîtra à la fermeture.';
    }
  }
  reprendre(serie: Cover) {
    this.cover = coverSettings(serie);
    this.changer();
  }
  async memoriser() {
    this.erreur = this.invalide;
    this.message = '';
    if (this.erreur || this.occupe || !this.pret) return;
    this.occupe = true;
    try {
      const serie = { ...($state.snapshot(this.cover) as Cover), title: this.cover.title.trim() };
      const series = [serie, ...this.series.filter((s) => s.title !== serie.title)].slice(0, 20);
      await put('state', '__covers', series);
      this.series = series;
      this.message = 'Série mémorisée. Retrouve-la sous « Mes séries ».';
    } catch {
      this.erreur = 'Enregistrement impossible. Vérifie l’espace libre et réessaie.';
    } finally {
      this.occupe = false;
    }
  }
}
export const atelierLibre = new AtelierLibre();

/** L’affiche d’un film. Chaque réglage valable s’enregistre dans le film, un réglage incomplet attend ici. */
export class AtelierFilm extends Atelier {
  moment = $state('');
  idee = $state('');
  refs = $state<string[]>([]);
  /** Repartir de l’affiche de la série au lieu d’en inventer une autre. */
  reprendre = $state(true);
  modifie = $state(false);
  private revision = 0;
  /** Derniers réglages communs avec le film : les relire effacerait l’espace que le créateur vient de taper. */
  private connus = '';
  private ecriture?: Promise<boolean>;
  constructor(readonly id: string) {
    super();
  }
  lire(reglages: Thumbnail) {
    const lus = JSON.stringify(reglages);
    if (this.modifie || lus === this.connus) return;
    this.connus = lus;
    this.cover = coverSettings(reglages);
    this.moment = reglages.moment;
    this.idee = reglages.idee ?? '';
    this.refs = [...reglages.refs];
    this.reprendre = !reglages.neuve;
  }
  /** Une écriture refusée pendant une production se retente à la fermeture. */
  override get enAttente() {
    return this.modifie;
  }
  override changer() {
    this.modifie = true;
    this.revision++;
    super.changer();
  }
  /** `ajouter` : le film n’a pas de miniature et le créateur vient d’en demander une. Sans clic, il n’en gagne jamais. */
  override async garder(ajouter = false): Promise<boolean> {
    await super.garder();
    if (this.ecriture) await this.ecriture;
    const film = production.pkg?.id === this.id;
    if (!film || (!this.modifie && !ajouter)) return film;
    if (!production.producer('mini') && !ajouter) return false;
    const serie = !!production.state.affiche;
    const planches = production.jobs.some((j) => j.group === 'char');
    this.erreur = this.invalide || (planches && !this.refs.length && !(serie && this.reprendre) ? 'Choisis au moins un personnage.' : '');
    if (this.erreur || production.running) return false;
    this.ecriture = this.ecrire(serie);
    try {
      return await this.ecriture;
    } finally {
      this.ecriture = undefined;
    }
  }
  private async ecrire(serie: boolean) {
    const revision = this.revision;
    const cover = $state.snapshot(this.cover) as Cover;
    // Le film termine parfois une autre écriture : l’attendre évite un message d’erreur pour un simple réglage.
    for (let n = 0; n < 20 && production.occupied; n++) await new Promise((r) => setTimeout(r, 100));
    const reglages: Thumbnail = {
      ...cover,
      title: cover.title.trim(),
      moment: this.moment.trim(),
      refs: [...this.refs],
      idee: this.idee.trim() || undefined,
      neuve: (serie && !this.reprendre) || undefined,
    };
    const fait = await production.setThumbnail(reglages, false);
    if (!fait) {
      this.erreur = 'Réglages non enregistrés. Vérifie le film et réessaie.';
      return false;
    }
    this.connus = JSON.stringify(reglages);
    if (revision === this.revision) this.modifie = false;
    return true;
  }
}
const films = new Map<string, AtelierFilm>();
export function atelierDuFilm(id: string) {
  const connu = films.get(id) ?? new AtelierFilm(id);
  films.set(id, connu);
  return connu;
}

/** Fermer l’app juste après une frappe ne doit pas perdre le dernier réglage. */
export async function garderAteliers() {
  await Promise.all([atelierLibre, ...films.values()].filter((a) => a.enAttente).map((a) => a.garder()));
}
desktop.avantFermeture(garderAteliers);
