import { join } from 'node:path';
import { type IpcMainInvokeEvent, WebContentsView } from 'electron';
import { type Choix, langues, QWEN, type SuiviVoix, type Texte } from '../../../src/lib/platform/transcription.ts';
import { chargerPoids } from '../services.ts';
import { Qwen } from './qwen.ts';
import type { Moteur } from './supervision.ts';

const PAGE = 'studio://app/transcription.html';
const panne = 'Transcription interrompue. Vérifie la vidéo et réessaie.';
type Tache = { s: SuiviVoix; vue?: WebContentsView; qwen?: Qwen; limite?: NodeJS.Timeout };
export class Transcriptions {
  private courante?: Tache;
  private derniere?: SuiviVoix;
  constructor(
    private moteur: Moteur,
    private donnees: string,
    private preload: string,
    private informer: (s: SuiviVoix) => void,
  ) {}
  get active() {
    return !!this.courante;
  }
  etat() {
    return this.courante?.s ?? this.derniere;
  }
  annuler(projet: string) {
    const t = this.courante;
    if (t && projet === t.s.projet && !t.s.saving) this.fin(t, 'arret', 'Transcription arrêtée.');
  }
  private fin(t: Tache, fin: SuiviVoix['fin'], stage: string) {
    if (this.courante !== t) return;
    t.qwen?.fermer();
    this.courante = undefined;
    clearTimeout(t.limite);
    this.derniere = { ...t.s, fin, stage, saving: false, loadedMB: undefined };
    this.informer(this.derniere);
    const wc = t.vue?.webContents;
    if (wc && !wc.isDestroyed()) wc.close();
  }
  async lancer({ projet, model, language }: Choix) {
    if (this.active) throw new Error('Une transcription est déjà en cours.');
    if (
      typeof projet !== 'string' ||
      !/^[^:\0]{1,256}$/.test(projet) ||
      model !== QWEN ||
      typeof language !== 'string' ||
      !Object.hasOwn(langues, language)
    )
      throw new Error('Réglages de transcription inconnus.');
    const choix = { projet, model, language };
    const t: Tache = { s: { ...choix, since: Date.now(), stage: 'Ouverture de la vidéo…' } };
    this.courante = t;
    this.informer(t.s);
    try {
      const cle = 'draft:' + projet;
      const [avant, video] = await Promise.all([
        this.moteur.projets({ nom: 'lire', args: ['state', cle] }),
        this.moteur.projets({ nom: 'lire', args: ['media', cle + ':video'] }),
      ]);
      if (this.courante !== t) return;
      if (typeof avant !== 'string' || !video || typeof video !== 'object' || !('id' in video) || typeof video.id !== 'string')
        throw new Error('Ajoute la vidéo source avant de la transcrire.');
      const media = video.id;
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
      const echec = () => {
        if (!t.s.saving) this.fin(t, 'erreur', panne);
      };
      wc.once('render-process-gone', echec);
      wc.once('destroyed', echec);
      const verifier = (e: IpcMainInvokeEvent) => {
        if (this.courante !== t || t.s.saving || e.sender !== wc || e.senderFrame !== wc.mainFrame || wc.mainFrame.url !== PAGE)
          throw new Error('Transcription inactive.');
        clearTimeout(t.limite);
        t.limite = setTimeout(echec, 15 * 60 * 1000);
      };
      t.limite = setTimeout(echec, 30000);
      wc.ipc.handle('studio:voix:source', (e) => {
        verifier(e);
        return { ...choix, media };
      });
      wc.ipc.handle('studio:voix:progression', (e, stage, loadedMB) => {
        verifier(e);
        if (typeof stage === 'string') {
          t.s = { ...t.s, stage: stage.slice(0, 200), loadedMB: Number.isFinite(loadedMB) ? loadedMB : undefined };
          this.informer(t.s);
        }
      });
      wc.ipc.handle('studio:voix:passage', async (e, pcm) => {
        verifier(e);
        const stage = t.s.stage;
        let pret = false;
        t.qwen ??= new Qwen(
          join(this.donnees, 'qwen'),
          language,
          (loadedMB) => {
            if (this.courante !== t) return;
            clearTimeout(t.limite);
            t.limite = setTimeout(echec, 15 * 60 * 1000);
            t.s = { ...t.s, stage: 'Chargement du modèle Qwen3-ASR', loadedMB };
            this.informer(t.s);
          },
          chargerPoids,
        );
        try {
          return await t.qwen.passage(pcm, () => {
            pret = true;
            if (t.s.stage !== stage) {
              t.s = { ...t.s, stage, loadedMB: undefined };
              this.informer(t.s);
            }
          });
        } catch {
          if (this.courante === t)
            this.fin(
              t,
              'erreur',
              pret
                ? 'Transcription interrompue. Vérifie le pilote graphique ou importe les sous-titres.'
                : 'Chargement impossible. Vérifie ta connexion et l’espace libre, puis réessaie.',
            );
          return '';
        }
      });
      wc.ipc.handle('studio:voix:fin', async (e, resultat?: Texte, erreur?: string) => {
        verifier(e);
        if (!resultat) return this.fin(t, 'erreur', typeof erreur === 'string' ? erreur.slice(0, 300) : panne);
        t.s = { ...t.s, stage: 'Enregistrement de la transcription…', saving: true, loadedMB: undefined };
        this.informer(t.s);
        try {
          await this.moteur.projets({ nom: 'transcrire', args: [cle, avant, media, resultat] });
          this.fin(t, 'ok', 'Transcription terminée.');
        } catch (e) {
          this.fin(t, 'erreur', e instanceof Error ? e.message : panne);
        }
      });
      await wc.loadURL(PAGE);
    } catch (e) {
      this.fin(t, 'erreur', e instanceof Error && !('code' in e) ? e.message : panne);
    }
  }
}
