// État propre à l'application de bureau : installation des outils IA et connexion des comptes.
// Hors de l'app (aperçu, tests Chromium), `disponible` reste faux et rien n'est appelé.

import type { CompteRelie } from './accounts';
import { garderMiniatures } from './atelier.svelte';
import { attendreEcritures } from './db';
import { flushActivity, log, reportIssue } from './feedback.svelte';
import { type AgentCompte, bureau, cause, type EtatOutils } from './platform/electron';
import { flushSettings } from './settings.svelte';

class Bureau {
  readonly disponible = !!bureau;
  outils = $state<EtatOutils | undefined>();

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
      await garderMiniatures();
      await flushActivity().catch(() => {});
      await flushSettings().catch(() => {});
      await attendreEcritures();
    });
  }

  get prets() {
    return this.outils?.etat === 'prets';
  }

  instructions = $state<Partial<Record<CompteRelie, string>>>({});
  /** Comptes dont la fenêtre de connexion est ouverte : à vérifier quand l’utilisateur revient. */
  attentes = $state<AgentCompte[]>([]);

  relie(agent: CompteRelie) {
    this.attentes = this.attentes.filter((a) => a !== agent);
    delete this.instructions[agent];
  }

  private essaiDreamina = 0;
  /**
   * Dreamina se relie dans le navigateur et répond une fois sa page confirmée, au plus cinq minutes après.
   * Vrai quand le compte peut être vérifié, faux si un nouvel essai a remplacé celui-ci.
   */
  private async connecterDreamina() {
    const essai = ++this.essaiDreamina;
    this.instructions.seedance =
      'ClipClap prépare l’outil de Dreamina, puis ouvre sa page dans ton navigateur. Connecte-toi et accepte la demande : ton compte se vérifie tout seul.';
    const suite = await window.studio?.dreamina?.connecter().catch((e) => ({ message: cause(e).message, code: 'panne' as const }));
    if (essai !== this.essaiDreamina) return false;
    if (suite && 'code' in suite) {
      this.instructions.seedance = suite.message;
      log(`Connexion Dreamina : ${suite.message}`, true);
    } else delete this.instructions.seedance;
    return true;
  }

  async connecter(agent: CompteRelie) {
    this.relie(agent);
    if (agent === 'seedance') return this.connecterDreamina();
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
    // La connexion se termine dans une autre fenêtre : le retour dans l’app la vérifie.
    return false;
  }
}

export const desktop = new Bureau();
