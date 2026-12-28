import { aRelever } from './compteTikTok';
import { cause } from './platform/electron';
import type { EtatTikTok } from './platform/tiktok';

// L'attente de l'accord dans le navigateur et le dernier relevé survivent à un détour par une autre page.
class CompteTikTokEtat {
  etat = $state.raw<EtatTikTok>();
  occupe = $state<'connexion' | 'releve' | 'oubli'>();
  erreur = $state('');
  message = $state('');
  private annulee = false;

  /** Vrai si l'opération a réussi. L'état se relit aussi après un échec : TikTok a pu mettre fin à l'accès. */
  private async agir(action: NonNullable<typeof this.occupe>, faire: () => Promise<EtatTikTok>, message = '') {
    if (this.occupe) return false;
    this.occupe = action;
    this.erreur = this.message = '';
    this.annulee = false;
    try {
      this.etat = await faire();
      this.message = message;
      return true;
    } catch (e) {
      if (!this.annulee) this.erreur = cause(e).message;
      this.etat = (await window.studio.compteTikTok?.etat().catch(() => undefined)) ?? this.etat;
      return false;
    } finally {
      this.occupe = undefined;
    }
  }

  /** Le dernier relevé gardé par le bureau, sans rien demander à TikTok. */
  async charger() {
    if (!this.occupe) this.etat = (await window.studio?.compteTikTok?.etat()) ?? this.etat;
  }
  async ouvrir() {
    const service = window.studio?.compteTikTok;
    if (!service || this.occupe) return;
    try {
      this.etat = await service.etat();
    } catch (e) {
      this.erreur = cause(e).message;
      return;
    }
    if (aRelever(this.etat)) await this.relever();
  }
  relever() {
    return this.agir('releve', () => window.studio.compteTikTok!.relever());
  }
  connecter(cle?: string, secret?: string) {
    return this.agir('connexion', () => window.studio.compteTikTok!.connecter(cle, secret), 'Compte TikTok connecté.');
  }
  annuler() {
    this.annulee = true;
    void window.studio.compteTikTok?.annuler();
  }
  async oublier() {
    let revoque = true;
    const fait = await this.agir('oubli', async () => {
      ({ revoque } = await window.studio.compteTikTok!.oublier());
      return { cle: false, connecte: false };
    });
    if (fait)
      this.message = revoque
        ? 'Compte déconnecté. ClipClap a effacé ta clé et tes relevés de cet ordinateur.'
        : 'Ta clé et tes relevés sont effacés de cet ordinateur, mais TikTok n’a pas confirmé. Retire aussi l’accès de ton app dans les réglages de sécurité de TikTok.';
    return fait;
  }
}
export const compteTikTok = new CompteTikTokEtat();
