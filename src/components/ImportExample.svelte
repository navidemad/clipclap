<script lang="ts">
// Un vrai extrait de scénario, avec les titres que l’import reconnaît, et ce que chaque partie devient dans le film.
const parties = [
  {
    nom: 'Le titre',
    extrait: '# 🎬 HISTOIRE : La robe volée\nDurée : ~22 secondes',
    sens: 'Le nom du film dans tes projets, et sa durée prévue.',
  },
  {
    nom: 'Un personnage',
    extrait:
      '## MAËLLE — Framboise, la mariée trahie\n🔒 Voix : timbre chaud, débit rapide\n🎨 PLANCHE DE RÉFÉRENCE — MAËLLE :\nUne framboise humanoïde au gilet noir…',
    sens: 'Une planche à générer. Elle garde le même visage et la même voix dans toutes les scènes.',
  },
  {
    nom: 'Une scène',
    extrait: '## SCÈNE 1 — La robe disparue — 6 secondes\nCe qui change : on découvre que la robe a disparu.',
    sens: 'Une vidéo du film. Sa durée est dans le titre : 6, 10 ou 15 secondes.',
  },
  {
    nom: 'Son image de départ',
    extrait: '### 🖼️ PROMPT IMAGE\nUne loge de mariage, Maëlle devant un portant vide…',
    sens: 'La première image de la scène, à valider avant de lancer la vidéo.',
  },
  {
    nom: 'Sa vidéo et ses répliques',
    extrait: '### 🎬 Version normale : 6 s\nRÉPLIQUE 1 — Maëlle : "Ma robe ?! Qui a fait ça ?"',
    sens: 'Le mouvement et les dialogues. Les sous-titres du film en viennent aussi.',
  },
  {
    nom: 'La miniature et la fin',
    extrait: '## 🖼️ MINIATURE\nMaëlle brandit le cintre vide…\n[FIN DU PACKAGE]',
    sens: 'L’image de couverture. La dernière ligne prouve que rien n’a été coupé.',
  },
];
</script>

<details class="text-sm">
  <summary class="w-fit cursor-pointer font-semibold text-link">Voir un exemple de structure</summary>
  <div class="mt-3 grid gap-2">
    <div class="grid grid-cols-2 gap-cartes text-xs font-semibold text-fg-muted" aria-hidden="true"><p>Ce que l’IA écrit</p><p>Ce que ça devient dans ton film</p></div>
    <dl class="grid gap-2">
      {#each parties as { nom, extrait, sens } (nom)}
        <div class="grid grid-cols-2 items-center gap-cartes">
          <dd class="order-1 rounded-control bg-input p-3 font-mono text-xs whitespace-pre-line text-fg wrap-anywhere">{extrait}</dd>
          <dt class="order-2 grid gap-1"><span class="font-semibold">{nom}</span><span class="text-fg-muted">{sens}</span></dt>
        </div>
      {/each}
    </dl>
    <p class="text-fg-muted">C’est un extrait. Pour importer, colle le scénario complet, avec toutes les scènes.</p>
  </div>
</details>
