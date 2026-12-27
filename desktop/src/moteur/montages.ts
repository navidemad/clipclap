import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { bornesValides } from '../../../src/lib/coupe.ts';
import { checkedMix, defaultMix } from '../../../src/lib/mix.ts';
import { POLICE } from '../../../src/lib/planMontage.ts';
import type { DemandeMontage, EtatMontage, Film } from '../../../src/lib/platform/montage.ts';
import type { Media } from '../../../src/lib/platform/projets.ts';
import { publicationValide, textePublication } from '../../../src/lib/publication.ts';
import { segments } from '../chemins.ts';
import type { Outil } from '../outils-recette.ts';
import type { Envoi } from '../partage.ts';
import { Stockage } from '../stockage.ts';
import type { Telechargements } from '../telechargements.ts';
import { mesurerGain, rendre, type SousTitres } from './rendu.ts';
import type { Moteur } from './supervision.ts';
import { retirerAbandons } from './travail.ts';

const scenesValides = (scenes: unknown) =>
  Array.isArray(scenes) &&
  scenes.length > 0 &&
  scenes.length <= 500 &&
  scenes.every((n) => Number.isSafeInteger(n) && n >= 0) &&
  new Set(scenes).size === scenes.length;

export class Montages {
  private courant?: { projet: string; controle: AbortController; fin: Promise<void> };
  private registre: Stockage;
  private suivi = new Map<string, EtatMontage>();
  /** Gain par contenu de vidéo : l'aperçu et les scripts le redemandent souvent. */
  private niveaux = new Map<string, number>();
  private arret = new AbortController();
  constructor(
    private donnees: string,
    private moteur: Moteur,
    private sorties: Telechargements,
    private outils: () => Record<Outil, string>,
    private contenu: string,
    private informer: (etat: EtatMontage) => void,
  ) {
    this.registre = new Stockage(join(donnees, 'films.json'));
    // Ici, pas dans le processus du moteur : lui peut redémarrer pendant un rendu.
    void retirerAbandons(donnees);
  }
  get actif() {
    return Boolean(this.courant);
  }
  etat(projet: string): EtatMontage {
    if (typeof projet !== 'string' || !projet || projet.length > 256) throw new Error('Film inconnu.');
    const cle = 'film:' + projet;
    const film = this.registre.lire(cle)[cle] as Film | undefined;
    return { ...this.suivi.get(projet), projet, film };
  }
  chemin(projet: string) {
    const f = this.etat(projet).film;
    if (!f) throw new Error('Film introuvable. Relance le montage.');
    return this.sorties.retrouver(f.id, f.relatif);
  }
  retrouver(jeton: string) {
    const f = Object.values(this.registre.lire()).find((v) => (v as Film).jeton === jeton) as Film | undefined;
    if (!f) throw new Error('Film inconnu.');
    return { fichier: this.sorties.retrouver(f.id, f.relatif), taille: f.taille };
  }
  annuler(projet: string) {
    if (this.courant?.projet === projet) this.courant.controle.abort();
  }
  fermer() {
    this.arret.abort();
    this.courant?.controle.abort();
    return this.courant?.fin;
  }
  /** Gain en dB de chaque scène, celui du film. La page désigne des scènes et ne reçoit que des nombres. */
  async gains(projet: string, scenes: number[]) {
    this.etat(projet);
    if (!scenesValides(scenes)) throw new Error('Vérifie les scènes du montage.');
    const { ffmpeg } = this.outils();
    const gains: number[] = [];
    for (const chemin of await this.originaux(projet, scenes)) {
      const gain = this.niveaux.get(chemin) ?? (await mesurerGain(ffmpeg, chemin, this.donnees, this.arret.signal));
      this.niveaux.set(chemin, gain);
      gains.push(gain);
    }
    return gains;
  }
  private lire(magasin: 'state' | 'pkgs', cle: string) {
    return this.moteur.projets({ nom: 'lire', args: [magasin, cle] });
  }
  private async originaux(projet: string, scenes: number[]) {
    const cles = scenes.map((n) => `${projet}:video:${n}`);
    const medias = (await this.moteur.projets({ nom: 'medias', args: [cles] })) as (Media | undefined)[];
    return Promise.all(medias.map((m) => this.original(m)));
  }
  private async original(m?: Media) {
    if (!m || !/^[a-f0-9]{64}$/.test(m.id)) throw new Error('Une vidéo manque. Vérifie les fichiers du film.');
    const chemin = join(await realpath(this.donnees), 'originaux', m.id);
    if ((await realpath(chemin)) !== chemin) throw new Error('Fichier déplacé. Vérifie les vidéos.');
    return chemin;
  }
  /** Ce que le téléphone peut lire d'un film : le dernier MP4, la miniature et le texte à publier. */
  async envoi(projet: string): Promise<Envoi> {
    const fichier = this.chemin(projet);
    const { taille } = this.etat(projet).film as Film;
    const { title } = JSON.parse(String((await this.lire('pkgs', projet)) ?? '{}'));
    const { publication, stale } = JSON.parse(String((await this.lire('state', projet)) ?? '{}'));
    const [mini] = (await this.moteur.projets({ nom: 'medias', args: [[`${projet}:mini`]] })) as (Media | undefined)[];
    // Une miniature à refaire, déplacée ou d'un format inattendu ne part pas : le film s'envoie quand même.
    const image =
      mini && !stale?.mini && /^image\/(png|jpeg|webp)$/.test(mini.type) ? await this.original(mini).catch(() => undefined) : undefined;
    return {
      titre: typeof title === 'string' && title ? title : 'Ton film',
      texte: publicationValide(publication) ? textePublication(publication) : '',
      film: { fichier, taille, type: 'video/mp4' },
      ...(mini && image && { miniature: { fichier: image, taille: mini.taille, type: mini.type } }),
    };
  }
  lancer(d: DemandeMontage) {
    if (this.actif) throw new Error('Un montage est déjà en cours. Attends sa fin.');
    const { projet, scenes, coupes, srt, ass } = d;
    this.etat(projet);
    if (
      segments(d.repertoire).length !== (d.dossier ? 1 : 2) ||
      !scenesValides(scenes) ||
      (coupes !== undefined && !bornesValides(coupes, scenes.length)) ||
      typeof srt !== 'string' ||
      srt.length > 1_000_000 ||
      (ass !== undefined && (typeof ass !== 'string' || ass.length > 10_000_000))
    )
      throw new Error('Vérifie les scènes du montage.');
    const controle = new AbortController();
    const publier = (e: EtatMontage) => {
      this.suivi.set(projet, e);
      this.informer(this.etat(projet));
    };
    const progres = (etape: string, progression: number) => publier({ projet, etape, progression });
    const fin = this.executer(d, controle.signal, progres)
      .finally(() => {
        this.courant = undefined;
      })
      .then(
        () => publier({ projet }),
        (e) =>
          publier({
            projet,
            erreur: controle.signal.aborted
              ? 'Montage arrêté.'
              : e?.code === 'ENOSPC'
                ? 'Libère de la place sur le disque.'
                : e instanceof Error && !('code' in e) && e.constructor === Error
                  ? e.message
                  : 'Vérifie le dossier de sortie et les vidéos.',
          }),
      );
    this.courant = { projet, controle, fin };
    progres('Lecture des scènes', 0);
  }
  private async executer(d: DemandeMontage, signal: AbortSignal, progres: (texte: string, n: number) => void) {
    const { projet, scenes, coupes, srt, ass } = d;
    const film = JSON.parse(String((await this.lire('pkgs', projet)) ?? 'null'));
    if (!film || film.id !== projet || (film.scenes && JSON.stringify(film.scenes) !== JSON.stringify(scenes)))
      throw new Error('Le film a changé. Vérifie les scènes.');
    const version = await this.lire('state', projet);
    const etat = JSON.parse(String(version ?? '{}'));
    const mix = checkedMix(etat.mix ?? defaultMix);
    if (scenes.some((n) => etat.stale?.[`video:${n}`])) throw new Error('Une vidéo manque. Vérifie les fichiers du film.');
    const charger = async () => ({
      clips: await this.originaux(projet, scenes),
      coupes,
      mix,
      srt,
      ass,
    });
    const sources = await charger();
    const livrer = async (chemin: string, mode: SousTitres) => {
      if (
        version !== (await this.lire('state', projet)) ||
        !(await this.lire('pkgs', projet)) ||
        JSON.stringify(await charger()) !== JSON.stringify(sources)
      )
        throw new Error('Les scènes ont changé. Relance le montage.');
      const taille = (await stat(chemin)).size;
      const relatif = d.repertoire + '/' + (mode === 'separes' ? 'film-sous-titres-separes.mp4' : 'film.mp4');
      const id = await this.sorties.ouvrir({ chemin: relatif, taille, dossier: d.dossier, conflit: 'overwrite' });
      try {
        for await (const bloc of createReadStream(chemin, { highWaterMark: 1024 * 1024 })) {
          signal.throwIfAborted();
          await this.sorties.bloc(id, bloc);
        }
        signal.throwIfAborted();
        const recu = await this.sorties.terminer(id);
        await this.registre.ecrire({ ['film:' + projet]: { jeton: randomUUID(), id: recu.id, relatif, taille, mode } });
      } catch (e) {
        await this.sorties.annuler(id);
        throw e;
      }
    };
    await rendre(this.donnees, { ...this.outils(), police: join(this.contenu, POLICE.fichier) }, sources, signal, progres, livrer);
  }
}
