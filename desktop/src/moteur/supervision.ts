import { join } from 'node:path';
import { type UtilityProcess, utilityProcess } from 'electron';
import type { Operation } from './commandes.ts';
import type { Commande, Travail } from './file.ts';
import type { Message } from './service.ts';
import type { OperationVeille } from './veille.ts';

type Rappel = (valeur?: unknown, erreur?: string) => void;
type Accomplir = (travail: Travail, signal: AbortSignal) => Promise<string | undefined>;

// La fenêtre n'a aucune responsabilité dans le lancement, la reprise ou l'arrêt du moteur.
export class Moteur {
  private processus?: UtilityProcess;
  private numero = 0;
  private rappels = new Map<number, Rappel>();
  private arret?: Promise<void>;
  private echecs: number[] = [];
  private lancer: () => void;
  constructor(
    dossier: string,
    accomplir: Accomplir,
    module = join(import.meta.dirname, 'processus.js'),
    signaler: (detail: string) => void = () => {},
  ) {
    this.lancer = () => {
      const enfant = utilityProcess.fork(module, [dossier], {
        serviceName: 'ClipClap · Moteur',
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      this.processus = enfant;
      // La cause d'un arrêt n'existe que sur la sortie d'erreur, qui finit parfois après l'événement « exit ».
      let detail = '';
      enfant.stderr?.on('data', (d: Buffer) => {
        detail = (detail + d).slice(-4000);
      });
      enfant.stderr?.once('end', () => {
        if (detail) signaler(detail.trim());
      });
      const controles = new Map<string, AbortController>();
      enfant.on('message', (m: Message) => {
        if (this.processus !== enfant || this.arret) return;
        if ('numero' in m) {
          this.rappels.get(m.numero)?.(m.valeur, m.erreur);
          this.rappels.delete(m.numero);
        } else if ('journal' in m) signaler(m.journal);
        else if ('annuler' in m) controles.get(m.annuler)?.abort();
        else if ('travail' in m) {
          const { travail } = m;
          const controle = new AbortController();
          controles.set(travail.id, controle);
          const signal = controle.signal;
          const terminer = (resultat?: string) => {
            controles.delete(travail.id);
            if (signal.aborted || this.arret || this.processus !== enfant) return;
            enfant.postMessage({ termine: travail, resultat });
          };
          void Promise.resolve()
            .then(() => accomplir(travail, signal))
            .then(terminer, () => terminer());
        }
      });
      enfant.once('exit', () => {
        this.processus = undefined;
        for (const controle of controles.values()) controle.abort();
        for (const rappel of this.rappels.values()) rappel(undefined, 'Le moteur s’est arrêté. Vérifie le résultat avant de relancer.');
        this.rappels.clear();
        // Une base ou une installation défectueuse ne doit pas provoquer une boucle de redémarrages.
        this.echecs = this.echecs.filter((t) => Date.now() - t < 60000);
        this.echecs.push(Date.now());
        if (!this.arret && this.echecs.length <= 3) this.lancer();
      });
    };
    this.lancer();
  }

  get pid() {
    return this.processus?.pid;
  }

  appeler(action: Commande) {
    return this.envoyer({ action }) as Promise<Travail | undefined>;
  }
  projets(operation: Operation) {
    return this.envoyer({ operation });
  }
  veille(veille: OperationVeille) {
    return this.envoyer({ veille });
  }
  private envoyer(message: { operation: Operation } | { veille: OperationVeille } | { action: Commande }): Promise<unknown> {
    return new Promise((ok, non) => {
      if (this.arret || !this.processus) return non(new Error('Moteur indisponible. Redémarre ClipClap.'));
      const numero = ++this.numero;
      this.rappels.set(numero, (valeur, erreur) => (erreur ? non(new Error(erreur)) : ok(valeur)));
      try {
        this.processus.postMessage({ numero, ...message });
      } catch (e) {
        this.rappels.delete(numero);
        non(e);
      }
    });
  }

  fermer() {
    const enfant = this.processus;
    if (!enfant) return Promise.resolve();
    this.arret ??= new Promise<void>((ok, non) => {
      const doux = setTimeout(() => enfant.kill(), 1500);
      const force = setTimeout(() => {
        // Sous macOS, kill() peut se limiter à SIGTERM. Attendre la vraie sortie avant tout redémarrage.
        if (enfant.pid) {
          try {
            process.kill(enfant.pid, 'SIGKILL');
          } catch {}
        }
      }, 3000);
      const limite = setTimeout(() => non(new Error('Le moteur ne s’est pas arrêté.')), 6000);
      enfant.once('exit', () => {
        for (const t of [doux, force, limite]) clearTimeout(t);
        ok();
      });
      enfant.postMessage({ fin: true });
    });
    return this.arret;
  }
}
