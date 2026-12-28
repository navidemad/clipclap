import { createHash, randomUUID } from 'node:crypto';
import type { Evenement, Liaisons } from './liaison.ts';
import type { Travail } from './moteur/file.ts';
import type { Moteur } from './moteur/supervision.ts';

type Envoi = { port: string; id: string; message: unknown; fragment: boolean; fin?: (resultat?: string) => void };

// La présence d'un port ne vaut pas autorisation d'envoyer. Seul le moteur, après réservation durable,
// déclenche l'écriture de la demande dans le tube de l'agent.
export class Generations {
  private ports = new Map<string, Envoi>();
  private demandes = new Map<string, Envoi>();
  private directes = new Map<string, { envoyer: () => Promise<boolean>; parti: () => void }>();
  private liaisons: Liaisons;
  constructor(liaisons: Liaisons) {
    this.liaisons = liaisons;
  }

  async inscrire(moteur: Moteur, port: string, id: string, agent: 'codex' | 'grok', message: unknown, deuxImages = false) {
    if (this.demandes.has(id) || this.ports.has(port)) throw new Error('Demande déjà en cours.');
    const prefixe = agent === 'codex' && deuxImages ? 'acp:duo:' : 'acp:';
    const revision = prefixe + createHash('sha256').update(JSON.stringify(message)).digest('hex');
    const envoi = { port, id, message, fragment: false };
    this.ports.set(port, envoi);
    this.demandes.set(id, envoi);
    try {
      await moteur.appeler({ type: 'inscrire', id, agent, revision });
    } catch (e) {
      this.evenement(port, { fin: true });
      throw e;
    }
  }

  /** Happy Wan, Magi 2 et Seedance se paient à la vidéo, sans hôte ACP. Même garde : une seule tentative durable par scène, puis un seul envoi. */
  async inscrireMagi(moteur: Moteur, id: string, message: unknown, envoyer: () => Promise<boolean>) {
    if (this.directes.has(id)) throw new Error('Demande déjà en cours.');
    const revision = 'magi:' + createHash('sha256').update(JSON.stringify(message)).digest('hex');
    // Retirer la demande suffit à empêcher tout envoi tardif : le moteur ne la trouvera plus.
    let alarme: NodeJS.Timeout | undefined;
    const parti = new Promise<void>((ok, non) => {
      this.directes.set(id, { envoyer, parti: ok });
      alarme = setTimeout(() => non(new Error('Le moteur n’a pas lancé la demande.')), 60000);
    });
    try {
      await Promise.all([moteur.appeler({ type: 'inscrire', id, agent: 'magi', revision }), parti]);
    } finally {
      clearTimeout(alarme);
      this.directes.delete(id);
    }
  }

  evenement(port: string, e: Evenement) {
    const envoi = this.ports.get(port);
    if (!envoi) return;
    const m = 'message' in e ? (e.message as { part?: string; done?: boolean; error?: string }) : undefined;
    if (m?.part) envoi.fragment = true;
    if (m && !m.done && !m.error) return;
    this.ports.delete(port);
    this.demandes.delete(envoi.id);
    envoi.fin?.(m?.done && envoi.fragment ? envoi.id : undefined);
  }

  async executer(t: Travail, signal: AbortSignal) {
    if (signal.aborted) return;
    if (t.revision.startsWith('magi:')) {
      const directe = this.directes.get(t.id);
      // Après une coupure, la scène garde sa demande : l'utilisateur la récupère sans nouvel envoi.
      if (!directe || t.etat === 'verification') return;
      if (t.etat === 'preparation') return 'prêt';
      if (t.etat !== 'envoi') return;
      this.directes.delete(t.id);
      const envoi = directe.envoyer();
      directe.parti();
      return (await envoi) ? t.id : undefined;
    }
    if (t.etat === 'verification') return this.retrouver(t, signal);
    const envoi = this.demandes.get(t.id);
    if (!envoi) return;
    if (t.etat === 'preparation') {
      signal.addEventListener(
        'abort',
        () => {
          if (this.demandes.get(t.id) !== envoi) return;
          this.evenement(envoi.port, { fin: true });
          this.liaisons.fermer(envoi.port);
        },
        { once: true },
      );
      return 'prêt';
    }
    if (t.etat !== 'envoi') return;
    return new Promise<string | undefined>((ok) => {
      const arreter = () => {
        this.evenement(envoi.port, { fin: true });
        this.liaisons.fermer(envoi.port, 0);
      };
      signal.addEventListener('abort', arreter, { once: true });
      envoi.fin = (id) => {
        signal.removeEventListener('abort', arreter);
        ok(id);
      };
      try {
        // Le second hôte recontrôle la marge avant son propre prompt, même si le premier a donné son accord.
        if (t.revision.startsWith('acp:duo:') && [...this.demandes.values()].some((d) => d !== envoi && d.fin))
          envoi.message = { ...(envoi.message as object), autreImageEnCours: true };
        this.liaisons.poster(envoi.port, envoi.message);
        envoi.message = undefined;
      } catch {
        arreter();
      }
    });
  }

  // Après une coupure, ne transmettre que l'identifiant au cache de la liaison. Ni texte ni référence.
  private retrouver(t: Travail, signal: AbortSignal) {
    return new Promise<string | undefined>((ok) => {
      const port = randomUUID();
      let fragment = false;
      const fin = (id?: string) => {
        clearTimeout(delai);
        signal.removeEventListener('abort', arreter);
        this.liaisons.fermer(port);
        ok(id);
      };
      const arreter = () => fin();
      const delai = setTimeout(arreter, 30000);
      signal.addEventListener('abort', arreter, { once: true });
      try {
        this.liaisons.ouvrir(port, (e) => {
          if ('fin' in e) return fin();
          const m = e.message as { part?: string; done?: boolean; error?: string };
          if (m?.part) fragment = true;
          if (m?.done || m?.error) fin(m.done && fragment ? t.id : undefined);
        });
        this.liaisons.poster(port, { agent: t.tache.startsWith('vid:') ? 'grok' : 'codex', collect: t.id });
      } catch {
        fin();
      }
    });
  }
}
