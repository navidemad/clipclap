<script lang="ts">
import X from '@lucide/svelte/icons/x';
import type { Variantes } from '@/lib/variantes';
import Button from '../ui/Button.svelte';

// Trois accroches et trois fins proposées par l’IA. Le choix part avec la prochaine modification.
let {
  options,
  auteur,
  accroche = $bindable(''),
  fin = $bindable(''),
  disabled,
  onfermer,
}: { options: Variantes; auteur: string; accroche?: string; fin?: string; disabled: boolean; onfermer: () => void } = $props();
</script>

<div class="grid grid-cols-2 gap-3 text-sm wrap-anywhere">
  {#each ['Accroche', 'Fin'] as titre (titre)}
    {const textes = $derived(titre === 'Accroche' ? options.accroches : options.fins)}
    <fieldset class="grid min-w-0 content-start gap-2">
      <legend class="pb-1 font-semibold">{titre}</legend>
      {#each ['', ...textes] as texte (texte)}
        <label class="flex items-start gap-2 cursor-pointer">
          <input type="radio" name={titre} class="mt-1 accent-accent" {disabled} checked={(titre === 'Accroche' ? accroche : fin) === texte}
            onchange={() => { if (titre === 'Accroche') accroche = texte; else fin = texte; }} />
          {texte ? `${textes.indexOf(texte) + 1} · ${texte}` : 'Garder la proposition'}
        </label>
      {/each}
    </fieldset>
  {/each}
  <p class="col-span-2 text-fg-muted">{auteur} conseille l’accroche {options.accroche} et la fin {options.fin}. {options.raison}</p>
</div>
<div><Button size="sm" variant="ghost" {disabled} onclick={onfermer}><X size={14} aria-hidden="true" />Fermer sans modifier</Button></div>
