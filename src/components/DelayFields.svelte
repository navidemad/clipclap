<script lang="ts">
import { delays, saveSettings, settings } from '@/lib/settings.svelte';
import { field, label } from './ui';

// Une saisie incomplète ne doit jamais affecter une demande en cours de préparation.
const invalid = $state({ imgTimeout: false, botTimeout: false });
</script>

<div class="grid grid-cols-2 gap-4">
  {#each delays as { key, kind, min, max } (key)}
    {const id = $derived(key === 'imgTimeout' ? 'delay-image' : 'delay-video')}
    <div class={label}>
      <label for={id}>Délai par {kind} <span class="sr-only">en minutes</span></label>
      <span class="relative">
        <input {id} type="number" {min} {max} required step="1" class="{field} pr-12 font-normal"
          value={settings[key]} aria-invalid={invalid[key]} aria-describedby="{id}-hint"
          oninput={(e) => invalid[key] = !e.currentTarget.validity.valid}
          onchange={(e) => {
            if (!e.currentTarget.validity.valid) return;
            settings[key] = e.currentTarget.valueAsNumber;
            void saveSettings('delais');
          }} />
        <span aria-hidden="true" class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-normal text-fg-subtle">min</span>
      </span>
      <span id="{id}-hint" aria-live="polite" class="text-xs font-normal {invalid[key] ? 'text-warning' : 'text-fg-muted'}">
        {#if invalid[key]}Entre un nombre entier de {min} à {max}. Délai conservé · {settings[key]} min
        {:else}De {min} à {max} minutes{/if}
      </span>
    </div>
  {/each}
</div>
