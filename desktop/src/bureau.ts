import { lstat, opendir, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { app, type BrowserWindow, Menu, type MenuItemConstructorOptions, Notification, session, type Tray } from 'electron';
import type { EtatMontage } from '../../src/lib/platform/montage.ts';
import type { SuiviVoix } from '../../src/lib/platform/transcription.ts';
import type { TravailProduction } from '../../src/lib/platform/travaux.ts';

type Activite = { cle: string; texte: string; pourcent?: number; pause?: boolean };
type Nature = 'production' | 'montage' | 'transcription';

export class Bureau {
  private actifs = new Map<Nature, Activite>();
  private dernier?: Activite;
  private attente?: string;
  private icone?: Tray;
  private modele = '';
  constructor(
    private fenetre: () => BrowserWindow | null,
    private montrer: () => void,
    private suspendre: (id: string) => void,
  ) {}
  brancher(icone?: Tray) {
    this.icone = icone;
    this.actualiser();
  }
  async espace() {
    const dossier = app.getPath('userData');
    const disque = await statfs(dossier);
    const originaux = join(dossier, 'originaux');
    let taille = 0;
    for await (const fichier of await opendir(originaux)) {
      if (!fichier.isFile() || !/^[a-f0-9]{64}$/.test(fichier.name)) continue;
      const meta = await lstat(join(originaux, fichier.name));
      if (meta.isFile()) taille += meta.size;
    }
    return { libre: disque.bavail * disque.bsize, originaux: taille, cache: await session.defaultSession.getCacheSize() };
  }
  destination() {
    const cle = this.attente;
    this.attente = undefined;
    return cle;
  }
  private ouvrir(cle: string) {
    this.attente = cle;
    this.montrer();
    this.fenetre()?.webContents.send('studio:destination');
  }
  private terminer(nature: Nature, cle: string, texte: string) {
    if (this.actifs.get(nature)?.cle === cle) this.actifs.delete(nature);
    this.dernier = { cle, texte };
    this.actualiser();
    if (!app.isPackaged || this.fenetre()?.isFocused() || !Notification.isSupported()) return;
    try {
      const n = new Notification({ title: 'Studio TikTok', body: texte });
      n.once('click', () => this.ouvrir(cle));
      n.show();
    } catch {
      /* Le menu reste disponible sans autorisation de notification. */
    }
  }
  production(s: TravailProduction) {
    const cle = 'pkg:' + s.projet;
    if (s.etat === 'termine')
      return this.terminer(
        'production',
        cle,
        s.erreur ? 'Production à vérifier' : s.message?.includes('arrêtée') ? 'Production arrêtée' : 'Étape terminée. Vérifie le film.',
      );
    if (s.etat === 'attente') return;
    const enCours = s.progres?.gpt ?? s.progres?.grok;
    this.actifs.set('production', {
      cle,
      texte: s.etat === 'actif' ? (enCours?.title ?? 'Production en cours') : 'Arrêt demandé',
      pause: s.etat === 'actif',
    });
    this.actualiser();
  }
  transcription(s: SuiviVoix) {
    const cle = 'draft:' + s.projet;
    if (s.fin) return this.terminer('transcription', cle, s.fin === 'erreur' ? 'Transcription à vérifier' : s.stage);
    this.actifs.set('transcription', { cle, texte: s.stage });
    this.actualiser();
  }
  montage(s: EtatMontage) {
    const cle = 'pkg:' + s.projet;
    if (!s.etape) return this.terminer('montage', cle, s.erreur ? 'Montage interrompu. Vérifie le film.' : 'Ton MP4 est prêt.');
    this.actifs.set('montage', { cle, texte: 'Montage · ' + (s.progression ?? 0) + ' %', pourcent: s.progression });
    this.actualiser();
  }
  actualiser() {
    const w = this.fenetre();
    const pourcent = this.actifs.get('montage')?.pourcent;
    if (w && !w.isDestroyed()) w.setProgressBar(pourcent === undefined ? (this.actifs.size ? 2 : -1) : pourcent / 100);
    const modele = JSON.stringify([[...this.actifs], this.dernier]);
    if (!this.icone || this.modele === modele) return;
    this.modele = modele;
    const items: MenuItemConstructorOptions[] = [{ label: 'Ouvrir le Studio', click: this.montrer }];
    for (const [type, etat] of this.actifs) {
      items.push({ id: 'ouvrir-' + type, label: etat.texte, click: () => this.ouvrir(etat.cle) });
      if (etat.pause) items.push({ id: 'pause', label: 'Arrêter après cette tâche', click: () => this.suspendre(etat.cle.slice(4)) });
    }
    const dernier = this.dernier;
    if (dernier && ![...this.actifs.values()].some((t) => t.cle === dernier.cle)) {
      items.push({ label: dernier.texte, click: () => this.ouvrir(dernier.cle) });
    }
    items.push({ type: 'separator' }, { label: 'Quitter le Studio', click: () => app.quit() });
    this.icone.setToolTip(['Studio TikTok', ...[...this.actifs.values()].map((s) => s.texte)].join(' · ').slice(0, 120));
    this.icone.setContextMenu(Menu.buildFromTemplate(items));
  }
}
