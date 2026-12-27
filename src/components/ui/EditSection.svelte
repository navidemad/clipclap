<script lang="ts">
import type { Snippet } from 'svelte';
import { card } from '../ui';
import Button from './Button.svelte';

let { open = $bindable(false), title, summary, children }: { open?: boolean; title: string; summary: string; children: Snippet } = $props();

const id = $props.id();
</script>

<section class="{card} min-w-0">
  <div class="flex items-center gap-bloc">
    <h2 class="text-lg font-semibold">{title}</h2>
    <p class="min-w-0 grow truncate text-sm text-fg-muted">{open?'':summary}</p>
    <Button size="sm" aria-label="{open?'Replier':'Modifier'} · {title}" aria-controls={id} aria-expanded={open} onclick={()=>open=!open}>{open?'Replier':'Modifier'}</Button>
  </div>
  <div {id} hidden={!open} class="mt-bloc">{@render children()}</div>
</section>
