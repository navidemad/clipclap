import { type Alerte, reviewTake, type Take } from './visual';

type Prise = Take & { gardee?: boolean };

// Consentement limité à la production ouverte. Une seule demande à la fois, sans relance sur échec.
export class VisualReview {
  enabled = $state(false);
  current = $state<number>();
  error = $state('');
  results = $state.raw<Record<string, Alerte[]>>({});
  private film?: string;
  private takes = $state.raw<Prise[]>([]);
  private controller?: AbortController;
  private finir?: () => void;
  /** `garder` : enregistre un résultat avec le film. Une prise déjà lue ne se redemande pas après un redémarrage. */
  constructor(private garder?: (take: Take, alertes: Alerte[]) => Promise<unknown>) {}

  /** Prises sans résultat, hors celles que le créateur garde telles quelles. */
  get restantes() {
    return this.takes.filter((t) => !this.results[t.key] && !t.gardee);
  }
  /** `connus` : résultats enregistrés avec le film, par clé de prise. Deux scènes peuvent partager un même fichier. */
  sync(film: string | undefined, takes: Prise[], connus: Record<string, Alerte[]> = {}) {
    if (film !== this.film) {
      this.stop();
      this.film = film;
      this.error = '';
      this.results = {};
    }
    const keys = new Set(takes.map((t) => t.key));
    // Une correction du scénario ou d’une référence ne doit pas refacturer la même vidéo.
    if (
      this.enabled &&
      this.takes.some(
        (t) => (this.results[t.key] || this.current === t.n) && !keys.has(t.key) && takes.some((u) => u.n === t.n && u.url === t.url),
      )
    ) {
      this.stop();
      this.error = 'Les références ont changé. Active à nouveau le contrôle pour comparer les prises.';
    }
    if (this.current != null && this.takes.some((t) => t.n === this.current && !keys.has(t.key))) this.cancel();
    this.takes = takes;
    const gardes = Object.entries(this.results).filter(([key]) => keys.has(key));
    const enregistres = takes.flatMap((t) => (connus[t.key] ? [[t.key, connus[t.key]] as const] : []));
    this.results = Object.fromEntries([...enregistres, ...gardes]);
    void this.next();
  }
  start() {
    this.error = '';
    this.enabled = true;
    void this.next();
  }
  /** Une passe sur les vidéos déjà reçues. Le contrôle automatique garde l’état choisi avant elle, sauf après une panne. */
  async passe() {
    const automatique = this.enabled;
    const fini = new Promise<void>((ok) => {
      this.finir = ok;
    });
    this.start();
    await fini;
    if (!automatique) this.stop();
  }
  private terminer() {
    this.finir?.();
    this.finir = undefined;
  }
  private cancel() {
    this.controller?.abort();
    this.controller = undefined;
    this.current = undefined;
  }
  stop() {
    this.enabled = false;
    this.cancel();
    this.terminer();
  }
  /** Une demande de plus, seulement sur clic. L'alerte reste affichée, avec l'avis de la relecture. */
  async preciser(n: number, alerte: Alerte) {
    const take = this.takes.find((t) => t.n === n && this.results[t.key]?.includes(alerte));
    if (!take || this.controller || alerte.avis) return;
    this.error = '';
    await this.demander(take, async (signal) => {
      const [vue] = await reviewTake(take, signal, alerte);
      const relue: Alerte = vue ? { ...alerte, ...vue, avis: 'confirmee' } : { ...alerte, avis: 'ecartee' };
      return this.results[take.key].map((a) => (a === alerte ? relue : a));
    });
  }
  private async next() {
    if (!this.enabled || this.controller) return;
    const [take] = this.restantes;
    if (!take) return this.terminer();
    await this.demander(take, (signal) => reviewTake(take, signal));
  }
  private async demander(take: Take, lire: (signal: AbortSignal) => Promise<Alerte[]>) {
    this.current = take.n;
    const controller = new AbortController();
    this.controller = controller;
    try {
      const findings = await lire(controller.signal);
      if (controller.signal.aborted) return;
      this.results = { ...this.results, [take.key]: findings };
      // Un enregistrement refusé laisse le résultat à l’écran : le contrôle continue.
      await this.garder?.(take, findings).catch(() => {});
      if (controller.signal.aborted) return;
    } catch {
      if (controller.signal.aborted) return;
      this.error = `Scène ${take.n} · Analyse interrompue. Vérifie la vidéo et ton quota Codex avant de reprendre.`;
      this.stop();
      return;
    }
    this.controller = undefined;
    this.current = undefined;
    void this.next();
  }
}
