<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { confirmation } from '@/lib/settings.svelte';

// La même confirmation à côté de chaque titre : la région existe avant le message pour être annoncée.
let { section, texte = 'Enregistré' }: { section: string; texte?: string } = $props();
const visible = $derived(confirmation.saved === section);
</script>

<span class="self-center text-sm leading-none font-semibold text-success fade {visible ? 'opacity-100' : 'opacity-0'}" aria-live="polite"
  >{#if visible}{texte} <Check size={16} class="inline" aria-hidden="true" />{/if}</span
>
