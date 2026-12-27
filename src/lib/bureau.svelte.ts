// État propre à l'application de bureau : installation des outils IA et connexion des comptes.
// Hors de l'app (aperçu, tests Chromium), `disponible` reste faux et rien n'est appelé.
import { attendreEcritures } from './db';
import { flushActivity, reportIssue } from './feedback.svelte';
import { type AgentCompte, bureau, type EtatOutils } from './platform/electron';
import { flushSettings } from './settings.svelte';

class Bureau {
  readonly disponible = !!bureau;
  outils = $state<EtatOutils | undefined>();
  private saisies: (() => Promise<unknown>)[] = [];

  constructor() {
    if (!bureau) return;
    void bureau.outils.etat().then((etat) => {
      this.outils ??= etat;
    });
    bureau.outils.ecouter((etat) => {
      this.outils = etat;
    });
    // Le journal attend 500 ms avant d'être enregistré : fermer l'app ne doit pas en perdre la fin.
    bureau.fermeture?.preparer(async () => {
      // Les champs s'enregistrent quand on les quitte : fermer pendant la frappe perdait le texte.
      (document.activeElement as HTMLElement | null)?.blur();
      await Promise.allSettled(this.saisies.map((f) => f()));
      await flushActivity().catch(() => {});
      await flushSettings().catch(() => {});
      await attendreEcritures();
    });
  }

  /** Une saisie qui attend la fin de la frappe s’enregistre ici avant que l’app ne ferme. */
  avantFermeture(enregistrer: () => Promise<unknown>) {
    this.saisies.push(enregistrer);
  }

  get prets() {
    return this.outils?.etat === 'prets';
  }

  instructions = $state<Partial<Record<AgentCompte, string>>>({});
  /** Comptes dont la fenêtre de connexion est ouverte : à vérifier quand l’utilisateur revient. */
  attentes = $state<AgentCompte[]>([]);

  relie(agent: AgentCompte) {
    this.attentes = this.attentes.filter((a) => a !== agent);
    delete this.instructions[agent];
  }

  async connecter(agent: AgentCompte) {
    this.relie(agent);
    try {
      await bureau?.comptes.connecter(agent);
      this.instructions[agent] = 'Termine la connexion dans la fenêtre ouverte, puis reviens ici. ClipClap vérifie ton compte tout seul.';
      this.attentes.push(agent);
    } catch (e) {
      const message = e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : '';
      this.instructions[agent] =
        message === 'Outils en cours d’installation'
          ? 'Les outils IA s’installent encore. Réessaie dans quelques minutes.'
          : 'Le terminal ne s’est pas ouvert. Redémarre ClipClap puis réessaie.';
      reportIssue(this.instructions[agent]);
    }
  }
}

export const desktop = new Bureau();
