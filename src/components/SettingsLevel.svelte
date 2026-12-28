<script lang="ts">
import Brain from '@lucide/svelte/icons/brain';
import Leaf from '@lucide/svelte/icons/leaf';
import Scale from '@lucide/svelte/icons/scale';
import { saveSettings as changed, profiles, settings } from '@/lib/settings.svelte';
import CarteChoix from './CarteChoix.svelte';
import Enregistre from './Enregistre.svelte';
import ModelChoices from './ModelChoices.svelte';
import { card } from './ui';

// Le pictogramme dit l’effort : léger, équilibré ou réfléchi. Les lignes disent ce que le créateur va constater.
const niveaux = [
  {
    key: 'eco',
    Picto: Leaf,
    conseil: 'Pour tester une idée',
    resume: 'L’IA réfléchit peu à chaque étape, pour aller vite et ménager ton quota.',
    lignes: [
      ['Qualité', 'Un premier jet plus simple, à bien relire'],
      ['Attente', 'La plus courte'],
      ['Quota', 'Le moins utilisé : tu écris plus de films avant la limite'],
    ],
  },
  {
    key: 'balanced',
    Picto: Scale,
    conseil: 'Pour la plupart des films',
    recommande: true,
    resume: 'L’IA prend le temps pour l’histoire et le scénario, et va vite pour tes modifications.',
    lignes: [
      ['Qualité', 'Une histoire travaillée, des retouches simples'],
      ['Attente', 'Moyenne pour écrire, courte pour modifier'],
      ['Quota', 'Utilisation moyenne'],
    ],
  },
  {
    key: 'quality',
    Picto: Brain,
    conseil: 'Pour un film important',
    resume: 'L’IA réfléchit longtemps à chaque étape, même pour une petite modification.',
    lignes: [
      ['Qualité', 'La plus soignée pour l’histoire, les répliques et les scènes'],
      ['Attente', 'La plus longue, y compris pour modifier'],
      ['Quota', 'Le plus utilisé : la limite de ton abonnement arrive plus vite'],
    ],
  },
] as const;
</script>

<section class="{card} grid gap-bloc" aria-labelledby="tLevel">
  <div class="flex items-baseline gap-3">
    <h2 id="tLevel" class="flex items-center gap-2 text-lg font-semibold"><Brain size={20} class="shrink-0 text-link" aria-hidden="true" />Niveau d’écriture</h2>
    <Enregistre section="level" />
  </div>
  <p class="text-sm text-fg-muted">Plus l’IA réfléchit, plus elle soigne ton histoire, mais plus tu attends. Le prix de ton abonnement ne change pas.</p>
  <div class="grid w-fit grid-cols-3 gap-4" role="group" aria-label="Niveau d’écriture">
    {#each niveaux as { key, Picto, ...carte } (key)}
      <CarteChoix titre={profiles[key]} {...carte} choisi={settings.profile === key} onclick={() => {
        settings.profile = key;
        changed('level');
      }}>
        {#snippet marque()}<span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent/12 text-link"><Picto size={20} aria-hidden="true" /></span>{/snippet}
      </CarteChoix>
    {/each}
  </div>
</section>
<ModelChoices />
