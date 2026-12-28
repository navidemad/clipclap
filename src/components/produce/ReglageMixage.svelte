<script lang="ts">
import MixButton from '../MixButton.svelte';

let { open = $bindable() }: { open: boolean } = $props();
</script>

<MixButton bind:open />
