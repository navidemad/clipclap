<script lang="ts">
import type { Suites } from '@/lib/suites';

// Ce que remplacer une image retire du film. Le même texte avant une génération, un fichier ajouté, une prise ou une variante.
let { suite }: { suite: Suites } = $props();
</script>

<p class="font-semibold text-warning">{suite.retire}</p>
<p>{suite.ensuite}</p>
