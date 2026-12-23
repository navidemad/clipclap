import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { checkedMix, defaultMix } from '../../../src/lib/mix.ts';
import { POLICE } from '../../../src/lib/planMontage.ts';
import type { DemandeMontage, EtatMontage, Film } from '../../../src/lib/platform/montage.ts';
import type { Media } from '../../../src/lib/platform/projets.ts';
import { segments } from '../chemins.ts';
import type { Outil } from '../outils-recette.ts';
import { Stockage } from '../stockage.ts';
import type { Telechargements } from '../telechargements.ts';
import { rendre, type SousTitres } from './rendu.ts';
import type { Moteur } from './supervision.ts';
import { retirerAbandons } from './travail.ts';

export class Montages {
  private courant?: { projet: string; controle: AbortController; fin: Promise<void> };
  private registre: Stockage;
  private suivi = new Map<string, EtatMontage>();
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
    this.courant?.controle.abort();
    return this.courant?.fin;
  }
  lancer(d: DemandeMontage) {
    if (this.actif) throw new Error('Un montage est déjà en cours. Attends sa fin.');
    const { projet, scenes, srt, ass } = d;
    this.etat(projet);
    if (
      segments(d.repertoire).length !== (d.dossier ? 1 : 2) ||
      !Array.isArray(scenes) ||
      !scenes.length ||
      scenes.length > 500 ||
      !scenes.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      new Set(scenes).size !== scenes.length ||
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
    const { projet, scenes, srt, ass } = d;
    const lire = (magasin: 'state' | 'media' | 'pkgs', cle: string) => this.moteur.projets({ nom: 'lire', args: [magasin, cle] });
    const film = JSON.parse(String((await lire('pkgs', projet)) ?? 'null'));
    if (!film || film.id !== projet || (film.scenes && JSON.stringify(film.scenes) !== JSON.stringify(scenes)))
      throw new Error('Le film a changé. Vérifie les scènes.');
    const version = await lire('state', projet);
    const etat = JSON.parse(String(version ?? '{}'));
    const mix = checkedMix(etat.mix ?? defaultMix);
    const racine = await realpath(this.donnees);
    const original = async (cle: string) => {
      const m = (await lire('media', projet + ':' + cle)) as Media | undefined;
      if (!m || !/^[a-f0-9]{64}$/.test(m.id) || etat.stale?.[cle])
        throw new Error('Une vidéo ou la musique manque. Vérifie les fichiers du film.');
      const chemin = join(racine, 'originaux', m.id);
      if ((await realpath(chemin)) !== chemin) throw new Error('Fichier déplacé. Vérifie les vidéos.');
      return chemin;
    };
    const charger = async () => ({
      clips: await Promise.all(scenes.map((n) => original('video:' + n))),
      musique: mix.music && mix.volume ? await original('music') : undefined,
      mix,
      srt,
      ass,
    });
    const sources = await charger();
    const livrer = async (chemin: string, mode: SousTitres) => {
      if (
        version !== (await lire('state', projet)) ||
        !(await lire('pkgs', projet)) ||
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
