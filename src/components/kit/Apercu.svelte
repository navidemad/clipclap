<script lang="ts">
import { COULEUR_HORS_CHAMP } from '@/lib/couleurs';
import { defaultMix } from '@/lib/mix';
import { groupesMots } from '@/lib/motsSousTitres';
import PhonePreview from '../PhonePreview.svelte';
import Storyboard from '../Storyboard.svelte';
import { card } from '../ui';
import { sections } from './exemples';
import { name } from './Legendes.svelte';

let safe = $state(true);
let chromeOn = $state(true);
const exempleMots = groupesMots([{ vid: 'RÉPLIQUE 1 — MAËLLE : "Qui a fait ça ?"', dur: 2 }], defaultMix.font, () => COULEUR_HORS_CHAMP)[0];
</script>

<section class="{card} grid gap-4" aria-labelledby="kTik">
  <div class="flex items-baseline gap-3">
    <h2 id="kTik" tabindex="-1" class="scroll-mt-6 grow text-lg font-semibold">{sections.kTik}</h2>
    <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Zones recouvertes</label>
    <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={chromeOn} /> Interface</label>
  </div>
  <div class="flex items-start gap-6">
    <PhonePreview subtitle="Ma robe ?! Qui a fait ça ?" groupe={exempleMots} temps={0.5} caption="La Robe Volée : elle découvre qui a volé sa robe le jour J" {safe} chrome={chromeOn}>
      <Storyboard scene={{n:1,title:'La robe disparue',change:'Maëlle découvre le cintre vide.'}} />
    </PhonePreview>
    <div class="grid max-w-[60ch] gap-2 text-sm text-fg-muted">
      <p>{@render name('FilmPlayer.svelte')} enchaîne les scènes au montage, toujours dans l’habillage de TikTok. Un clic sur l’image, Espace ou Entrée lit ou arrête ({@render name('BoutonLecture.svelte')}). Après l’export, {@render name('FilmExporte.svelte')} lit le vrai MP4 à l’export et à la publication.</p>
      <p>{@render name('PhonePreview.svelte')} : le film dans un téléphone, avec les onglets, la colonne d'actions, la légende, la barre de recherche et la barre de navigation, placés d’après des captures de TikTok. Les sous-titres reprennent la police, la taille, la marge et le mot coloré du montage ({@render name('SUB_STYLE')} dans montage.ts).</p>
      <p>{@render name('TikTokPreview.svelte')} : le dialogue de Produire qui lit le film scène après scène. La miniature a sa page, « Studio de miniatures ».</p>
      <p>Icônes et boîtier génériques, ni logo ni nom de marque. Sans l’interface, la vidéo entière apparaît, bords compris. Les zones rouges sont approximatives : ce que l’application recouvre, et les bords qu’un téléphone allongé rogne.</p>
    </div>
  </div>
</section>
