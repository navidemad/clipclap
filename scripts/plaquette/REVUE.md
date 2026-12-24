# Revue de ClipClap

Un créateur seul, sans formation technique, adapte une vidéo en film court avec des personnages IA.
Il travaille sur Mac ou Windows, en français et en thème sombre. Une génération peut prendre plusieurs minutes.
Il doit pouvoir quitter un projet puis comprendre ce qui est terminé, ce qui bloque et quelle action reprendre.

Commence par **Studio.png**. Ouvre **Studio.html** hors ligne pour voir les pages entières.
La référence `P02-max` désigne la vue P02 dans l’app agrandie, comme le créateur la voit. `P02-1180` montre la plus petite fenêtre permise.
Ajoute `#P02-max` à l’adresse de la plaquette pour l’ouvrir directement ou consulte `P02-max.png`.
`fenetres` dans `manifest.json` donne les dimensions.
Les vignettes montrent le haut des pages longues. Le défilement interne de certains panneaux reste hors champ.

## Revue demandée

1. **UX** — Suis S01 à A04, ou l’import I01 à I04, puis la production et le montage.
   À P01 et P02, que ferais-tu pour reprendre la vidéo sans relancer inutilement sa génération ?
   Compare P09 et P12. Quelles conditions concernent uniquement la nouvelle génération ?
   À P10, que perds-tu en confirmant ? À P11, repères-tu la scène en échec dans un film de douze scènes ?
2. **UI** — Juge l’app agrandie, puis cherche ce qui casse à 1 180 px. Vérifie la hiérarchie, les actions principales, la lisibilité des états
   sans la couleur et la cohérence avec le Kit D04.
3. **DX** — Pour les constats prioritaires, retrouve les composants via `manifest.json`.
   Examine les noms accessibles dans les fichiers `.aria.yml`. Si tu as le dépôt, vérifie aussi
   `DESIGN.md`, `src/components/ui.ts` et les tests. Identifie les changements réutilisables et propose un test.
   Sans accès au code, indique ce qui reste à confirmer.

Les comptes, les projets, les médias, les services IA et le disque sont simulés. Les aplats colorés et le silence
servent de données d’essai. Distingue les faits visibles des hypothèses sur les interactions, le clavier,
les performances et les fenêtres natives. Signale les vues manquantes.

## Format de réponse

Classe les cinq constats les plus importants par impact. Pour chacun, donne la référence et la largeur,
la zone ou le libellé précis, l’obstacle pour le créateur, la correction proposée et un moyen de la vérifier.
Termine par deux éléments à préserver. Ne modifie aucun fichier pendant cette revue.
