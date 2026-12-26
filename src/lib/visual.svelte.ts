import { type Alerte, reviewTake, type Take } from './visual';

// Consentement limité à la production ouverte. Une seule demande à la fois, sans relance sur échec.
export class VisualReview {
  enabled = $state(false);
  current = $state<number>();
  error = $state('');
  results = $state.raw<Record<string, Alerte[]>>({});
  private film?: string;
  private takes: Take[] = [];
  private controller?: AbortController;

  sync(film: string | undefined, takes: Take[]) {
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
    this.results = Object.fromEntries(Object.entries(this.results).filter(([key]) => keys.has(key)));
    void this.next();
  }
  start() {
    this.error = '';
    this.enabled = true;
    void this.next();
  }
  private cancel() {
    this.controller?.abort();
    this.controller = undefined;
    this.current = undefined;
  }
  stop() {
    this.enabled = false;
    this.cancel();
  }
  /** Une demande de plus, seulement sur clic. L'alerte reste affichée, avec l'avis de la relecture. */
  async preciser(n: number, alerte: Alerte) {
    const take = this.takes.find((t) => t.n === n && this.results[t.key]?.includes(alerte));
    if (!take || this.controller || alerte.avis) return;
    this.error = '';
    await this.demander(take, async (signal) => {
      const [vue] = await reviewTake(take, signal, alerte);
      const relue: Alerte = vue ? { ...vue, avis: 'confirmee' } : { ...alerte, avis: 'ecartee' };
      return this.results[take.key].map((a) => (a === alerte ? relue : a));
    });
  }
  private async next() {
    if (!this.enabled || this.controller) return;
    const take = this.takes.find((t) => !this.results[t.key]);
    if (take) await this.demander(take, (signal) => reviewTake(take, signal));
  }
  private async demander(take: Take, lire: (signal: AbortSignal) => Promise<Alerte[]>) {
    this.current = take.n;
    const controller = new AbortController();
    this.controller = controller;
    try {
      const findings = await lire(controller.signal);
      if (controller.signal.aborted) return;
      this.results = { ...this.results, [take.key]: findings };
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
