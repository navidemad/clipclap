---
name: revue
description: Réaliser la critique visuelle et l’audit technique Impeccable de la plaquette ClipClap, ou comparer les revues archivées. Pour une simple capture ou un contrôle ciblé d’écran, utiliser studio-verifier-interface.
---

# Revue de la plaquette ClipClap

Effectue les deux passes toi-même avec le modèle de la conversation. N’ouvre aucune autre
session, ne délègue pas et ne lance aucun client IA. Utilise uniquement les grilles de notation
d’Impeccable. Ses consignes de délégation, de pilotage et de sauvegarde ne s’appliquent pas ici.
Indique dans chaque rapport que les deux passes partagent le même contexte.

Si la demande porte uniquement sur l’historique, lance `bun run revue:historique` à la racine,
présente les écarts et les liens de `~/.clipclap/revues/historique.md`, puis arrête-toi.

## Préparer les preuves

Travaille à la racine, sans modifier les sources ni les documents du projet et sans génération IA réelle.
Suis les prérequis de [l’export](../studio-verifier-interface/SKILL.md#exporter-le-parcours-pour-une-revue-ux-ui-ou-dx).
Exécute successivement ces commandes. En cas d’échec de l’export, ne réutilise pas une ancienne plaquette.

```sh
bun run impeccable:install
bun run plaquette
.agents/skills/impeccable/scripts/impeccable context --target src/components/App.svelte > .output/plaquette/contexte.txt
```

Sous Windows, utilise le lanceur `impeccable.cmd` pour les deux commandes Impeccable.
Lis `AGENTS.md`, `DESIGN.md`, puis `contexte.txt`, `REVUE.md` et `manifest.json` dans
`.output/plaquette/`. Déduis le nombre de vues de `vues.length`. Ne consulte aucune ancienne note
avant d’avoir terminé les deux rapports.

Crée sous `~/.clipclap/revues/` un dossier unique par exécution, nommé avec la date UTC ISO
(deux-points remplacés par des tirets), la révision du manifeste et un suffixe aléatoire.
Copie dedans `Studio.html`, `manifest.json`, `REVUE.md`, `contexte.txt` et ce `SKILL.md`.

## Évaluer le parcours de la source au montage

1. **Critique sur 40.** Lis les critères de `.agents/skills/impeccable/reference/critique.md`
   et `critique-rubric.md` dans le même dossier. Pars de `Studio.png`, puis ouvre par lots les PNG
   individuels de chaque vue à 1 180 et 1 440 px. Le HTML sert à naviguer. Suis les questions de
   `REVUE.md` comme un créateur débutant qui réalise sa première vidéo. Examine la hiérarchie,
   la charge cognitive, la cohérence visuelle, le coût des générations, les attentes, erreurs et reprises.
   Enregistre `critique.md` et sa note avant de consulter les détections techniques.
2. **Audit sur 20.** Lis les critères de `.agents/skills/impeccable/reference/audit.md`.
   Exécute `.agents/skills/impeccable/scripts/impeccable detect --json src/components` et conserve
   sa sortie dans `detection.json` dans le dossier de la revue. Vérifie les alertes dans le code.
   Confronte les captures aux fichiers `.aria.yml`, aux composants du manifeste, à `DESIGN.md` et
   aux tests. Examine notamment le clavier, les noms accessibles et la maintenabilité. Respecte
   le périmètre ordinateur et thème sombre. Enregistre `audit.md`.

Pour chaque rapport autonome en français, justifie le verdict, les sous-notes et le total.
Indique les forces à préserver et classe les problèmes dédupliqués de P0 à P3. Pour chacun,
donne une référence avec largeur (ex. `P02-1180`), la preuve, l’impact, la correction et le test.
Termine par les priorités et les limites, dont les vues et comportements non vérifiés.
Distingue observations, hypothèses et effets des données simulées.

## Archiver et comparer

Après chaque passe, mets à jour `resultats.json` dans le dossier créé. Conserve les champs
`revision`, `modifie` et `version` du manifeste, ajoute `date` (début en ISO UTC), `vues` (nombre),
`echecs` (liste de messages) et une entrée par passe réussie (`critique`, `audit`) de cette forme :

```json
{"note": 27, "modele": null, "refus": 0, "captures": ["P02-1180.png", "P02-1440.png"]}
```

Renseigne le modèle seulement si connu, le nombre de refus d’outils constatés et les noms des PNG
individuels réellement examinés pour cette passe. Ne déduis jamais les lectures du manifeste.
En cas d’échec, de rapport vide, de total non entier ou hors barème, ou si aucun PNG individuel
n’a pu être vu, garde le rapport disponible, omets l’entrée et précise la cause dans `echecs`.
Poursuis l’autre passe si possible. Ne change pas de modèle pour contourner une limite.

Enfin, lance `bun run revue:historique`. Résume les priorités, la couverture et les écarts avec
la dernière paire complète. Signale les changements de modèle ou de méthode qui limitent la comparaison.
Donne les liens vers les rapports, la plaquette et l’historique, et signale tout échec.
