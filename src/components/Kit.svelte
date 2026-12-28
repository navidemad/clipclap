<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import { Verification } from '@/lib/verification.svelte';
import { VisualReview } from '@/lib/visual.svelte';
import ImportDialog from './ImportDialog.svelte';
import Apercu from './kit/Apercu.svelte';
import Commandes from './kit/Commandes.svelte';
import Comptes from './kit/Comptes.svelte';
import Creation from './kit/Creation.svelte';
import Etats from './kit/Etats.svelte';
import { sections } from './kit/exemples';
import Film from './kit/Film.svelte';
import Miniatures from './kit/Miniatures.svelte';
import Montage from './kit/Montage.svelte';
import Navigation from './kit/Navigation.svelte';
import Production from './kit/Production.svelte';
import Progression from './kit/Progression.svelte';
import Projets from './kit/Projets.svelte';
import Theme from './kit/Theme.svelte';
import Toast from './Toast.svelte';
import { card } from './ui';

/* Kit UI du studio : chaque composant et motif de DESIGN.md, rendu avec les vraies classes (ui.ts),
   les vrais jetons (theme.css) et les vrais composants. Sert à vérifier un changement de thème et à
   montrer aux agents ce qu'il faut réutiliser. */
const demoStart = Date.now() - 15000;
const exempleVerification = new Verification(new VisualReview(), () => []);
let importOpen = $state(false);
</script>

<div class="mx-auto grid max-w-[1400px] grid-cols-[var(--panneau-fixe)_minmax(0,1fr)] items-start gap-sections px-page pt-8 pb-12">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <nav aria-label="Sommaire du Kit" tabindex="0" class="sticky top-sous-bandeau grid max-h-[calc(100dvh-2rem)] overflow-y-auto p-1 text-sm">
    <p class="mb-2 px-2 font-semibold">Sommaire</p>
    {#each Object.entries(sections) as [id,title] (id)}
      <a href="#{id}" class="rounded-control px-2 py-1 text-fg-muted hover:bg-card-hover hover:text-fg">{title}</a>
    {/each}
  </nav>
  <main class="grid min-w-0 grid-cols-1 gap-6">
    <header class="grid gap-2">
      <h1 class="text-2xl font-semibold tracking-tight text-fg">Kit UI de ClipClap</h1>
      <p class="text-fg-muted">Explore les composants de ClipClap. Les choix que tu fais ici ne modifient pas tes projets.</p>
    </header>

    <Creation />
    <Miniatures />
    <Theme />
    <section class="{card} grid gap-3" aria-labelledby="kProjects">
      <h2 id="kProjects" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kProjects}</h2>
      <Projets />
      <Comptes />
      <Production {exempleVerification} />
      <Navigation />
    </section>
    <Commandes />
    <Etats {demoStart} />
    <Film {exempleVerification} />
    <Progression {demoStart} onouvrir={() => (importOpen = true)} />
    <Apercu />
    <Montage />
  </main>
</div>

<ImportDialog bind:open={importOpen} onimport={async () => {toast('Exemple du kit, sans enregistrer le film'); return true;}} />
<Toast />
