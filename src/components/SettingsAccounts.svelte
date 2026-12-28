<script lang="ts">
import Users from '@lucide/svelte/icons/users';
import { settings } from '@/lib/settings.svelte';
import ComptesRequis from './ComptesRequis.svelte';
import { card } from './ui';
</script>

<section class="{card} grid w-full gap-bloc" aria-labelledby="tAcp">
  <div class="grid gap-1">
    <h2 id="tAcp" tabindex="-1" class="flex items-center gap-2 text-lg font-semibold"><Users size={20} class="shrink-0 text-link" aria-hidden="true" />Comptes reliés à ClipClap</h2>
    <p class="text-sm text-fg-muted">Choisis un service par étape et connecte-le. ClipClap les vérifie tout seul, sans lancer de génération. Le quota restant date de la dernière vérification.</p>
  </div>
  <ComptesRequis inutiles />
  <!-- Une ancienne vidéo peut renvoyer ici pour Grok alors que sa carte n’y est plus. -->
  {#if settings.moteurVideo !== 'grok'}<p class="text-sm text-fg-muted">Pour relier ou régler Grok, choisis-le dans « Animer ».</p>{/if}
  <p id="limites" tabindex="-1" class="text-sm text-pretty text-fg-muted">Si tu as atteint la limite de ton abonnement, attends son renouvellement. Avec ChatGPT, Claude et Grok, ClipClap refuse les demandes qui pourraient entraîner des frais supplémentaires. Happy Wan et Magi 2 sont payants à part : ClipClap affiche leur prix et attend ta confirmation avant chaque lancement.</p>
</section>
