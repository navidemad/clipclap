---
name: studio-verifier-interface
description: Voir et capturer une page de ClipClap construite, hors d’Electron, avec un faux pont Studio et des données de démonstration (bun run preview). À utiliser pour vérifier un écran modifié, faire des captures à 1440 × 1000, produire une plaquette de revue UX/UI/DX ou montrer l'interface, avant de dire qu'un changement d'interface est fini.
---

# Vérifier l'interface

## Lancer l'aperçu

```bash
bun run preview                  # construit, puis sert /studio.html et /kit.html sur http://127.0.0.1:4173
bun run preview -- --no-build    # resservir le dernier build
PORT=4180 bun run preview        # autre port
```

Pour le développement, `bun run dev` sert aussi les deux pages et les fixtures avec rechargement à chaud. Pour contrôler le build, utilise `bun run preview`.

Lance-le en arrière-plan : il tourne jusqu'à ce que tu l'arrêtes. Il copie le build `.output/studio` dans `.output/preview` au démarrage : après un
nouveau `bun run build`, arrête-le et relance-le, sinon tu captures l'ancienne interface. `scripts/preview/stub.js` remplace `window.studio` ;
`scripts/preview/demo.js` expose `window.studioDemo` dans la page.

## Données de démonstration

Dans la page (console, ou `eval` de ton outil de navigateur) :

| Appel | Effet |
|---|---|
| `await studioDemo.importFixture('conforme')` | importe `test/fixtures/conforme.md` par la fenêtre d'import |
| `await studioDemo.seedProduction()` | production à mi-chemin : planches et scène 1 prêtes, vidéo 2 en échec, image 3 bloquée |
| `await studioDemo.image('Titre\|ligne 2', '#hex', '#hex')` | `File` PNG 9:16 en dégradé |
| `await studioDemo.video('#hex', '#hex', 2)` | `File` WebM 9:16 de 2 s |
| `studioDemo.drop(element, file)` | dépose un fichier sur un élément (vignette, zone de dépôt) |
| `studioDemo.button('Texte exact')` | trouve un bouton par son texte |

L'état vit dans l'IndexedDB du navigateur : pour repartir de zéro (écran d'accueil), ouvre une nouvelle session ou
un profil vierge.

## Capturer

- Taille : **1440 × 1000** et **1180 × 1000**, thème sombre (le studio l'impose). Capture la fenêtre pour ce que l'utilisateur voit
  d'abord, la page entière pour un écran long.
- Avec agent-browser : `open` l'URL, puis `set viewport 1440 1000`, puis `eval` / `screenshot`. Avec un autre outil
  (Playwright, navigateur intégré), même principe.
- Regarde chaque capture : texte coupé ou qui passe à la ligne, deux boutons principaux, état sans mot, contraste,
  message éphémère qui masque une zone, action principale sous la ligne de flottaison.
- Lis aussi les erreurs de la console.

## Contrôler un comportement dans Electron

Pour une capture ou une revue seule, l’aperçu suffit. Il simule la liaison, les téléchargements, le dossier
de sortie, les notifications et les permissions. Pour tester ces intégrations, choisis le scénario concerné.
Dans un worktree avec les dépendances installées, construis chaque partie absente ou modifiée, puis filtre
sur le titre du test. Par exemple pour le Kit :

```bash
bun run build
bun run --cwd=desktop build
node --test --test-name-pattern='essayer les personnages du Kit' test/parcours/import.mjs
```

Vérifie qu’au moins un scénario a été exécuté. Les tests tournent en arrière-plan et les parcours gardent
captures et traces d’échec dans `test-results/`. Réserve `STUDIO_VISIBLE=1` au débogage visible demandé.
Signale en « Pas vérifié » les comportements natifs non couverts. Garde la suite complète pour l’envoi.

## Exporter le parcours pour une revue UX, UI ou DX

Après `bun install --frozen-lockfile`, installe Chromium une fois avec `bunx playwright install chromium`.
Lance `bun run plaquette` à la racine. Le script reconstruit le Studio et remplace
`.output/plaquette/` après réussite. Garde tes annotations ailleurs.
Les deux profils Playwright sont jetables. Les requêtes HTTP de la page sont interceptées et le pont,
les médias, les échanges IA et l’état du disque sont simulés.

- Pour un designer, donne `Studio.html` seul (navigation au clavier, taille réelle et deux largeurs)
  ou `Studio.png` pour la planche fixe. Cite les retours avec la référence et la largeur, par exemple `P02-1180`.
- Pour un agent, joins `REVUE.md`, `manifest.json`, `Studio.png` et les PNG et fichiers ARIA concernés.
  Pour une revue complète, transmets le dossier.
- Avec Claude Code installé et connecté, `bun run revue` vérifie Impeccable, refait les captures et lance
  deux évaluations Fable sans intervention. Le prompt de `scripts/plaquette/prompt.md` et la plaquette
  sont destinés à Claude. Cette commande consomme du quota. Utilise `bun run plaquette` pour les captures seules.
- Ouvre `~/.clipclap/revues/historique.md` ou lance `bun run revue:historique` pour comparer les itérations
  de tous les worktrees de cette machine, sans nouvel appel à Claude. Chaque dossier daté conserve la
  plaquette HTML autonome, le manifeste, les consignes, les preuves Impeccable, `critique.md`, `audit.md`
  et `resultats.json` (notes, modèles, refus et PNG lus avec succès). Le HTML contient les images.
- Si une session échoue, l’autre rapport est conservé et la commande signale l’échec. La comparaison
  garde la dernière paire complète comme référence. Un rapport sans lecture confirmée d’un PNG individuel
  reste dans le dossier, sans note dans la comparaison. Vérifie aussi les différences de couverture et les
  limites indiquées par Fable avant de conclure à une régression.
- Pour une revue interactive sans archivage, ouvre `claude --model fable` puis utilise
  `/impeccable critique src/components/App.svelte` ou `/impeccable audit src/components/App.svelte`.

Dans `manifest.json`, chaque référence donne le composant principal et, pour chaque largeur (1 440 et 1 180 px),
le PNG et la représentation accessible Playwright (`.aria.yml`, page ou dialogue actif).
La fenêtre mesure 1 000 px de haut. Les pages longues sont entières, les dialogues et les sections ciblées sont cadrés.
Les fenêtres du système, les états transitoires et les services réels restent à vérifier séparément.

Pour ajouter une vue, reproduis son état dans `scripts/plaquette/parcours.mjs`, donne à `photo` une référence
inédite, le titre, le composant et un repère visible propre à cet état. Garde les anciennes références stables.
Pour un nouveau préfixe, complète l’ordre du catalogue et les groupes dans `scripts/plaquette/planche.mjs`.
