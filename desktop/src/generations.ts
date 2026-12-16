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
  private liaisons: Liaisons;
  constructor(liaisons: Liaisons) {
    this.liaisons = liaisons;
  }

  async inscrire(moteur: Moteur, port: string, id: string, agent: 'codex' | 'grok', message: unknown) {
    if (this.demandes.has(id) || this.ports.has(port)) throw new Error('Demande déjà en cours.');
    const revision = 'acp:' + createHash('sha256').update(JSON.stringify(message)).digest('hex');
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
