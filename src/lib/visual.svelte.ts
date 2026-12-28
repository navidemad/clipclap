import { type Alerte, reviewTake, type Take } from './visual';

type Prise = Take & { gardee?: boolean };

// Une seule demande à la fois, une seule par prise. Une panne arrête la passe : rien ne repart sans la suivante.
export class VisualReview {
  current = $state<number>();
  error = $state('');
  results = $state.raw<Record<string, Alerte[]>>({});
  private film?: string;
  private takes = $state.raw<Prise[]>([]);
  private controller?: AbortController;
  private enCours?: { seulement?: string[]; finir: () => void };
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
    // Une correction du scénario ou d’une référence ne fait pas redemander la même vidéo : son résultat la suit.
    const suivis = takes.flatMap((t) => {
      const avant = this.takes.find((u) => u.n === t.n && u.url === t.url);
      const connu = connus[t.key] ?? (avant && this.results[avant.key]);
      return connu ? [[t.key, connu] as const] : [];
    });
    if (this.current != null && this.takes.some((t) => t.n === this.current && !keys.has(t.key))) this.cancel();
    this.takes = takes;
    const gardes = Object.entries(this.results).filter(([key]) => keys.has(key));
    this.results = Object.fromEntries([...suivis, ...gardes]);
    void this.next();
  }
  /** Une passe sur les vidéos déjà reçues. `seulement` : les fichiers à regarder, sans reprendre ceux qui ont échoué avant. */
  async passe(seulement?: string[]) {
    this.stop();
    this.error = '';
    const { promise, resolve } = Promise.withResolvers<void>();
    this.enCours = { seulement, finir: resolve };
    void this.next();
    await promise;
  }
  private cancel() {
    this.controller?.abort();
    this.controller = undefined;
    this.current = undefined;
  }
  stop() {
    this.cancel();
    this.enCours?.finir();
    this.enCours = undefined;
  }
  private async next() {
    if (!this.enCours || this.controller) return;
    const { seulement } = this.enCours;
    const take = this.restantes.find((t) => !seulement || seulement.includes(t.url));
    if (!take) return this.stop();
    this.current = take.n;
    const controller = new AbortController();
    this.controller = controller;
    try {
      const findings = await reviewTake(take, controller.signal);
      if (controller.signal.aborted) return;
      this.results = { ...this.results, [take.key]: findings };
      // Un enregistrement refusé laisse le résultat à l’écran : le contrôle continue.
      await this.garder?.(take, findings).catch(() => {});
      if (controller.signal.aborted) return;
    } catch (e) {
      if (controller.signal.aborted) return;
      this.error = `Scène ${take.n} · ${(e as Error)?.message || 'Vérification interrompue. Réessaie dans un instant.'}`;
      this.stop();
      return;
    }
    this.controller = undefined;
    this.current = undefined;
    void this.next();
  }
}
