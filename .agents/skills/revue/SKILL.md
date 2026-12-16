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

---

## Préparer les preuves

Travaille à la racine, sans génération IA réelle. En mode **Revue seule**, ne modifie ni les
sources ni les documents du projet.
Suis les prérequis de [l’export](../studio-verifier-interface/SKILL.md#exporter-le-parcours-pour-une-revue-ux-ui-ou-dx).
Exécute successivement ces commandes. En cas d’échec de l’export, ne réutilise pas une ancienne plaquette.

```sh
bun run impeccable:install
bun run plaquette
.agents/skills/impeccable/scripts/impeccable context --target src/components/App.svelte > .output/plaquette/contexte.txt
