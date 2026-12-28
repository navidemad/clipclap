<script lang="ts">
import Pencil from '@lucide/svelte/icons/pencil';
import { saveSettings as changed, settings, storyWriter, type Writer, writerName, writerSite, writers } from '@/lib/settings.svelte';
import CarteChoix from './CarteChoix.svelte';
import Enregistre from './Enregistre.svelte';
import MarqueIA from './MarqueIA.svelte';
import { card, hint } from './ui';

const writer = $derived(storyWriter());
const name = $derived(writerName(writer));
const cartes: Record<Writer, { resume: string; lignes: [string, string][] }> = {
  claude: {
    resume: 'Claude écrit l’histoire et le scénario, ChatGPT s’occupe du reste.',
    lignes: [
      ['Comptes nécessaires', 'Claude pour écrire, ChatGPT pour les images'],
      ['Coût', 'Compris dans tes deux abonnements'],
    ],
  },
  chatgpt: {
    resume: 'ChatGPT écrit l’histoire et le scénario, et crée aussi les images.',
    lignes: [
      ['Compte nécessaire', 'ChatGPT seulement'],
      ['Coût', 'Compris dans ton abonnement. Le texte et les images se partagent son quota'],
    ],
  },
};
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tWriters">
  <div class="flex items-baseline gap-3">
    <h2 id="tWriters" class="flex items-center gap-2 text-lg font-semibold"><Pencil size={20} class="shrink-0 text-link" aria-hidden="true" />IA pour l’écriture</h2>
    <Enregistre section="writers" />
  </div>
  <p class="text-sm text-fg-muted">Prends celle dont tu as déjà l’abonnement.</p>
  <div class="grid w-fit grid-cols-2 gap-4" role="group" aria-label="IA qui écrit l’histoire">
    {#each writers as key (key)}
      <CarteChoix titre={writerName(key)} {...cartes[key]} choisi={writer === key} onclick={() => {
        settings.writer = key;
        changed('writers');
      }}>
        {#snippet marque()}<MarqueIA site={writerSite(key)} />{/snippet}
      </CarteChoix>
    {/each}
  </div>
  <p class="{hint} max-w-[70ch]" aria-live="polite">{name} adapte la vidéo, retravaille ta proposition et rédige le scénario. Il reçoit la transcription, les images cochées et les échanges précédents.</p>
</section>
