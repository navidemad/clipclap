<script lang="ts">
import Users from '@lucide/svelte/icons/users';
import type { Besoin } from '@/lib/accounts';
import { preparation } from '@/lib/preparation.svelte';
import { settings } from '@/lib/settings.svelte';
import { estHiggsfield, siteName } from '@/lib/tabs';
import ComptesRequis from './ComptesRequis.svelte';
import { card } from './ui';

// Un abonnement inutile avec les choix actuels reste proposé, sans passer pour un oubli.
const autres = $derived<Besoin[]>([
  { site: 'claude', role: 'Écriture', usage: 'Pour écrire avec Claude, choisis-le dans Réglages → Écriture.' },
  {
    site: 'grok',
    role: 'Vidéos',
    usage: `Tu crées tes vidéos avec ${siteName(settings.moteurVideo)}. Change de moteur dans Réglages → Images et vidéos.`,
  },
  // Une seule clé ouvre Happy Wan et Magi 2 : une ligne suffit quand aucun des deux ne sert.
  ...(window.studio?.higgsfield && !estHiggsfield(settings.moteurVideo)
    ? [
        {
          site: 'wan' as const,
          role: 'Vidéos',
          usage: 'Payant à la seconde avec ta clé Higgsfield. Choisis ce moteur dans Réglages → Images et vidéos.',
        },
      ]
    : []),
]);
const facultatifs = $derived(autres.filter(({ site }) => !preparation.besoins.some((b) => b.site === site)));
</script>

<section class="{card} grid w-full gap-bloc" aria-labelledby="tAcp">
  <div class="grid gap-1">
    <h2 id="tAcp" tabindex="-1" class="flex items-center gap-2 text-lg font-semibold"><Users size={20} class="shrink-0 text-link" aria-hidden="true" />Comptes reliés à ClipClap</h2>
    <p class="text-sm text-fg-muted">Connecte les comptes dont tu as besoin. ClipClap les vérifie tout seul, sans lancer de génération. Le quota restant date de la dernière vérification.</p>
  </div>
  <ComptesRequis {facultatifs} />
  <p id="limites" tabindex="-1" class="text-sm text-fg-muted">Si tu as atteint la limite de ton abonnement, attends son renouvellement. Avec ChatGPT, Claude et Grok, ClipClap refuse les demandes qui pourraient entraîner des frais supplémentaires. Happy Wan et Magi 2 sont payants à part : ClipClap affiche leur prix et attend ta confirmation avant chaque lancement.</p>
</section>
