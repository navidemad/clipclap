<script lang="ts">
import Plus from '@lucide/svelte/icons/plus';
import { siteName } from '@/lib/tabs';
import CarteChoix from '../CarteChoix.svelte';
import MarqueIA from '../MarqueIA.svelte';
import { card, dialogActions, field, fieldInline, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Switch from '../ui/Switch.svelte';
import { sections } from './exemples';
import { motif, name } from './Legendes.svelte';

let keepImages = $state(false);
let moteurChoisi = $state<'grok' | 'wan'>('grok');
let attached = $state(true);
</script>

<section class="{card} grid gap-3" aria-labelledby="kControls">
  <h2 id="kControls" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kControls}</h2>
  {@render motif('Bouton et interrupteur')}
  <div class="flex flex-wrap items-center gap-2">
    <Button variant="primary">Valider</Button>
    <Button size="sm">Récupérer le résultat</Button>
    <Button>Annuler</Button>
    <Button variant="danger-ghost">Supprimer</Button>
    <Button disabled title="Colle d’abord le texte">Analyser le texte</Button>
    <Button loading>Envoi</Button>
    <Switch label="Joindre les images" bind:checked={attached} />
  </div>
  <div class="grid gap-3 border-t border-border-subtle pt-3">
    {@render motif('Interrupteur avec une aide')}
    <Switch label="Garder les images dans le dossier" description="Toute la ligne est cliquable." bind:checked={keepImages} />
  </div>
  <div class="grid gap-3 border-t border-border-subtle pt-3">
    {@render motif('Carte de choix')}
    <div class="grid w-fit grid-cols-2 gap-4" role="group" aria-label="Exemple de cartes de choix">
      {#each ['grok', 'wan'] as const as site (site)}
        <CarteChoix titre={siteName(site)} conseil="Quand la prendre" recommande={site === 'grok'} resume="Ce que ce choix apporte au film." lignes={[['Compte nécessaire', 'Un abonnement'], ['Coût', 'Compris']]} choisi={moteurChoisi === site} onclick={() => (moteurChoisi = site)}>
          {#snippet marque()}<MarqueIA {site} />{/snippet}
        </CarteChoix>
      {/each}
    </div>
  </div>
</section>

<div class="grid grid-cols-2 gap-5">
  <section class="{card} grid content-start gap-4" aria-labelledby="kBtn">
    <h2 id="kBtn" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kBtn}</h2>
    {@render motif('Pied de dialogue')}
    <div class={dialogActions}>
      <Button>Annuler</Button>
      <Button variant="primary">Confirmer la génération</Button>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <Button size="sm">Aperçu TikTok</Button>
      <Button variant="ghost" size="sm">Copier le diagnostic</Button>
      <Button variant="halo" size="sm"><Plus size={16} aria-hidden="true" />Nouveau projet</Button>
      <Button variant="ghost" size="sm" disabled title="Attends la fin de la production">Refaire la miniature</Button>
      <Button disabled title="Possible quand toutes les vidéos sont prêtes">Passer à l’export</Button>
    </div>
    <p class={hint}>{@render name('primary')} une seule par écran · {@render name('secondary')} {@render name('ghost')} {@render name('danger')} {@render name('size="sm"')} ; désactivé = dire pourquoi.</p>
  </section>

  <section class="{card} grid content-start gap-4" aria-labelledby="kField">
    <h2 id="kField" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kField}</h2>
    <label class={label}>Modèle <select class={field} disabled aria-describedby="modelHint"><option>Automatique</option></select></label>
    <p class={hint} id="modelHint">Lecture des modèles en cours…</p>
    <label class={label}>Type de personnage <input class="{field} font-normal" placeholder="ex. parfum humanoïde" /></label>
    <div class="flex items-center gap-3 text-sm">
      <label class="flex items-center gap-2">Langue <select class={fieldInline}><option>français</option><option>anglais</option></select></label>
      <label class="flex items-center gap-2"><input type="checkbox" class="size-5 accent-link" checked /> Les envoyer à ChatGPT</label>
    </div>
    <label class={label}>Précisions <textarea aria-describedby="kHelp" rows="2" class="{field} font-normal"></textarea></label><p id="kHelp" class={hint}>Aide sous le champ, en {@render name('hint')}.</p>
  </section>
</div>
