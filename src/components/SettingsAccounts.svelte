<script lang="ts">
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import Users from '@lucide/svelte/icons/users';
import type { Besoin } from '@/lib/accounts';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import { settings } from '@/lib/settings.svelte';
import { estHiggsfield, siteName } from '@/lib/tabs';
import CleHiggsfield from './CleHiggsfield.svelte';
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
]);
const facultatifs = $derived(autres.filter(({ site }) => !preparation.besoins.some((b) => b.site === site)));

function cleChangee(cle: boolean) {
  preparation.oublier('wan', 'magi');
  // Le prix demandé ici vérifie aussi que la clé ouvre le moteur choisi, sans rien générer.
  if (cle && estHiggsfield(settings.moteurVideo)) void production.checkConnections(settings.moteurVideo);
}
</script>

<section class="{card} grid gap-3" aria-labelledby="tAcp">
  <div class="grid gap-1">
    <h2 id="tAcp" tabindex="-1" class="flex items-center gap-2 text-lg font-semibold"><Users size={20} class="shrink-0 text-link" aria-hidden="true" />Comptes reliés au Studio</h2>
    <p class="text-sm text-fg-muted">Connecte chaque compte dont tu as besoin avec ton abonnement, puis vérifie-le ici.</p>
  </div>
  <ComptesRequis {facultatifs} />
  <p id="limites" tabindex="-1" class="text-sm text-fg-muted">Si tu as atteint la limite de ton abonnement, attends son renouvellement. Avec ChatGPT, Claude et Grok, le Studio refuse les demandes qui pourraient entraîner des frais supplémentaires. Happy Wan et Magi 2 sont payants à part : le Studio affiche leur prix et attend ta confirmation avant chaque lancement.</p>
</section>
<section class="{card} grid gap-2" aria-labelledby="tGrok">
  <h2 id="tGrok" tabindex="-1" class="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={20} class="shrink-0 text-link" aria-hidden="true" />Vidéos avec Grok</h2>
  <p class="text-sm text-fg-muted">Si Grok ne peut pas conserver tes données, il ne peut pas créer la vidéo. Tu peux garder ce réglage et ajouter tes MP4 à la main.</p>
  <details class="text-sm"><summary class="cursor-pointer text-link">Voir le réglage de confidentialité de Grok</summary>
    <p class="mt-2">Dans la fenêtre de connexion de Grok, saisis /privacy pour vérifier le mode zéro rétention. Si tu le désactives, Grok pourra conserver les données envoyées.</p>
  </details>
</section>
{#if window.studio?.higgsfield}<CleHiggsfield service={window.studio.higgsfield} onchange={cleChangee} />{/if}
