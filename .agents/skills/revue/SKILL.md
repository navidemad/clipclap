---
name: revue
description: Réaliser la critique visuelle (/40) et l’audit technique (/20) Impeccable de la plaquette ClipClap, comparer les revues archivées, ou exécuter une boucle orientée objectif (`goal`) pour corriger les défauts prioritaires et faire monter la note Impeccable de manière vérifiée. Pour une simple capture ou un contrôle ciblé d’écran, utiliser studio-verifier-interface.
---

# Revue et amélioration Impeccable de ClipClap

Effectue toutes les passes toi-même avec le modèle de la conversation. N’ouvre aucune autre
session, ne délègue pas et ne lance aucun client IA. Utilise uniquement les grilles de notation
d’Impeccable. Ses consignes de délégation, de pilotage et de sauvegarde ne s’appliquent pas ici.
Indique dans chaque rapport que les deux passes partagent le même contexte.

## Modes d’exécution

Détermine le mode à partir de la commande reçue :

1. **Historique seul** (`historique`) : lance `bun run revue:historique` à la racine, présente
   les écarts et les liens de `~/.clipclap/revues/historique.md`, puis arrête-toi.
2. **Revue seule** (défaut) : lecture seule stricte. Ne modifie aucun fichier source ni document
   du projet. Exécute **Préparer les preuves → Évaluer → Archiver et comparer**.
3. **Mode Objectif (`goal`)** : déclenché lorsque la demande fixe une cible de note ou demande
   d’augmenter la note Impeccable (ex. `goal critique>=34 audit>=17 max=3`). Exécute la
   **Boucle d’amélioration orientée objectif** ci-dessous.

Paramètres acceptés en mode `goal` (avec valeurs par défaut) :
- `critique` : note cible `/40` (défaut : `+4` points au-dessus de la baseline, plafonné à `36/40`).
- `audit` : note cible `/20` (défaut : `+3` points au-dessus de la baseline, plafonné à `18/20`).
- `max` : nombre maximal d’itérations de correction (défaut : `3`).
- `priorites` : niveaux autorisés, ex. `P0,P1` (défaut : `P0,P1` ; n’attaque `P2` que si `P0` et `P1` sont soldés).
- `validation` : `auto` (enchaîne les itérations) ou `etape` (attend validation avant de coder chaque lot ; défaut : `etape` dès qu’un lot implique une refonte structurelle multi-écrans, `auto` sinon).

## Préparer les preuves

Travaille à la racine, sans génération IA réelle. En mode **Revue seule**, ne modifie ni les
sources ni les documents du projet.
Suis les prérequis de [l’export](../studio-verifier-interface/SKILL.md#exporter-le-parcours-pour-une-revue-ux-ui-ou-dx).
Exécute successivement ces commandes. En cas d’échec de l’export, ne réutilise pas une ancienne plaquette.

```sh
bun run impeccable:install
bun run plaquette
.agents/skills/impeccable/scripts/impeccable context --target src/components/App.svelte > .output/plaquette/contexte.txt
```

N’utilise pas l’installateur officiel d’Impeccable : il remplace le lien `.claude/skills` par un dossier
(vérifié en décembre 2026 avec la version 4.13.16).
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
   individuels de chaque vue dans l’app agrandie (`-max`), puis à 1 180 px. Note l’app agrandie ; 1 180 px sert à repérer ce qui casse. Le HTML sert à naviguer. Suis les questions de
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
donne une référence avec format (ex. `P02-max`), la preuve, l’impact, la correction et le test.
Termine par les priorités et les limites, dont les vues et comportements non vérifiés.
Distingue observations, hypothèses et effets des données simulées.

## Archiver et comparer

Après chaque passe, mets à jour `resultats.json` dans le dossier créé. Conserve les champs
`revision`, `modifie` et `version` du manifeste, ajoute `date` (début en ISO UTC), `vues` (nombre),
`echecs` (liste de messages) et une entrée par passe réussie (`critique`, `audit`) de cette forme :

```json
{"note": 27, "modele": null, "refus": 0, "captures": ["P02-1180.png", "P02-max.png"]}
```

Renseigne le modèle seulement si connu, le nombre de refus d’outils constatés et les noms des PNG
individuels réellement examinés pour cette passe. Ne déduis jamais les lectures du manifeste.
En cas d’échec, de rapport vide, de total non entier ou hors barème, ou si aucun PNG individuel
n’a pu être vu, garde le rapport disponible, omets l’entrée et précise la cause dans `echecs`.
Poursuis l’autre passe si possible. Ne change pas de modèle pour contourner une limite.

Enfin, lance `bun run revue:historique`. Résume les priorités, la couverture et les écarts avec
la dernière paire complète. Signale les changements de modèle, de taille d’écran (`fenetres` du manifeste) ou de méthode qui limitent la comparaison.
Donne les liens vers les rapports, la plaquette et l’historique, et signale tout échec.

## Boucle d’amélioration orientée objectif

1. Fais une revue complète : elle fixe la baseline et les cibles par défaut.
2. Choisis un lot de défauts des `priorites` autorisées. Avec `validation=etape`, présente-le et attends l’accord.
3. Corrige-le dans le worktree avec [studio-ecran](../studio-ecran/SKILL.md), puis lance les tests ciblés.
4. Refais une revue complète dans un nouveau dossier. Note l’interface obtenue sans tenir compte de la cible.
   Annule une correction qui dégrade une note ou un parcours.
5. Arrête-toi quand les deux cibles sont atteintes, après `max` itérations, ou quand il ne reste aucun défaut
   autorisé. Une cible manquée est un résultat valable : donne les notes obtenues et les défauts restants.

Termine par [studio-livrer-version](../studio-livrer-version/SKILL.md) si des sources ont changé.
