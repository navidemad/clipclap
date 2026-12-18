<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { radar } from '@/lib/radarEtat.svelte';
import { PAR_DEMANDE } from '@/lib/radarLecture';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Lecture des légendes par ChatGPT : sur demande seulement, car chaque lot consomme le compte de l'utilisateur.
const etat = $derived(radar.lecture);
const restantes = $derived(radar.restantes.length);
const lues = $derived(Object.keys(radar.lectures).length);
const lots = $derived(Math.ceil(restantes / PAR_DEMANDE));
</script>

<div aria-live="polite">
  {#if etat && 'total' in etat}
    <Notice tone="info" title="ChatGPT lit les légendes">
      <p class="tabular-nums">{etat.lues} sur {etat.total} vidéos lues. Les lots terminés sont gardés.</p>
      {#snippet aside()}<Button size="sm" variant="ghost" onclick={() => radar.arreterLecture()}>Arrêter</Button>{/snippet}
    </Notice>
  {:else if etat}
    <Notice tone="danger" title="Lecture interrompue">
      <p>{etat.erreur}{etat.lues ? ` Les ${etat.lues} vidéos déjà lues sont gardées.` : ''}</p>
      {#snippet aside()}<Button size="sm" onclick={() => radar.lireLegendes()}>Reprendre la lecture</Button>{/snippet}
    </Notice>
  {:else if restantes}
    <div class="flex flex-wrap items-center gap-3">
      <p class="{hint} mr-auto max-w-[720px]">
        ChatGPT peut résumer en français {restantes > 1 ? `les ${restantes} légendes pas encore lues` : 'la légende pas encore lue'}, traduire les accroches, repérer les idées racontées dans plusieurs langues et le genre de chaque histoire. Il ne voit pas les vidéos. Compte environ une minute{lots > 1 ? ` par lot de ${PAR_DEMANDE}, ${lots} lots` : ''}.
      </p>
      <Button size="sm" onclick={() => radar.lireLegendes()}><Sparkles size={16} aria-hidden="true" />Lire {restantes > 1 ? `les ${restantes} légendes` : 'la légende'} avec ChatGPT</Button>
    </div>
  {:else if lues}
    <p class={hint}>Résumés, concepts et genres lus par ChatGPT dans les légendes, sans voir les vidéos. Vérifie avant d’adapter.</p>
  {/if}
</div>
