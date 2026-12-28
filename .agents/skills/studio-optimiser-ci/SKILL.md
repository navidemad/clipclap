---
name: studio-optimiser-ci
description: Mesurer et réduire la durée des vérifications ClipClap en local ou sur GitHub Actions. Comparer les temps d’attente, les tâches parallèles et les caches de qualification Mac et Windows à couverture constante.
---

# Mesurer et optimiser la CI de ClipClap

## Établir la référence

Identifie le délai visé (retour sur une PR, qualification Windows, suite locale ou publication)
et lis les [règles de distribution](../../rules/distribution.md). Commence par les exécutions disponibles.

```bash
gh run list --workflow desktop.yml --limit 15 --json databaseId,headSha,event,conclusion,createdAt,url
gh run view "$RUN_ID" --json attempt,headSha,createdAt,startedAt,updatedAt,jobs,url
gh run view --job "$JOB_ID" --log
```

Choisis les identifiants dans les résultats précédents. Note la tentative, le système, les entrées
du workflow et les étapes effectivement exécutées. Dans `ci.yml`, une PR ordinaire peut vérifier
uniquement la version. Dans `desktop.yml`, distingue le mode rapide, le mode complet avec compression
et la compilation vidéo seule. L’option `mesures` sert à la transcription et change le parcours Windows.

## Localiser le délai

- Mesure le temps écoulé de la création à la fin, puis les durées des jobs et étapes.
  Pour chaque job, sépare l’attente des dépendances du délai avant démarrage une fois le job
  éligible. Ce délai peut inclure la sérialisation des runs. N’attribue au runner que l’attente prouvée.
- Reconstitue le chemin critique avec `needs`. En mode rapide, `electron` peut avancer pendant
  `video`, tandis que `paquets` attend `video`. Additionner les jobs parallèles surestime le délai.
- En local, compare les mêmes options de `scripts/ci/local.mjs` sur la même machine. Ne compte pas l’attente
  du tour (`scripts/ci/tour.mjs`), affichée au départ de la suite. Mesure sur secteur : sur batterie, Vitest est ralenti exprès.
  Vérifie les quatre processus (coquille et trois parts des parcours), y compris le plus lent.
- Distingue les caches des outils et de FFmpeg dans les journaux. Compare deux essais du même
  commit pour mesurer le réemploi. Sur Windows, modifier `desktop.yml` change aussi la clé FFmpeg
  dans `scripts/release/cache-essai.mjs`. Identifie les restaurations partielles et les recompilations.

## Vérifier le gain

Cible le poste dominant. Avant de paralléliser, vérifie les fichiers partagés, les profils et les
dépendances. Avant de modifier un cache, contrôle son invalidation et le traitement d’une archive
altérée. Garde les caches d’essai hors publication. Cible selon le changement
`bun run test test/cache-essai.test.js test/qualification-windows.test.js`.

Compare avant et après à mode, couverture et état de cache équivalents. Vérifie les tests exécutés,
les exclusions et les livrables, dont le rendu, la mise à jour et l’installateur quand ils s’appliquent.
Pour les commandes de qualification, suis [studio-livrer-version](../studio-livrer-version/SKILL.md).
Une mesure de performance ne demande aucune publication.

Présente les liens des runs, les commits et le nombre d’essais. Indique la médiane si tu as plusieurs
mesures comparables. Laisse les gains non mesurés explicitement ouverts.

| Mode et état du cache | Avant | Après | Gain | Attente | Étape déterminante | Couverture |
|---|---|---|---|---|---|---|
| Une ligne par comparaison | durée | durée | secondes et % | écart | cause observée | écarts éventuels |
