---
name: studio-verifier-interface
description: Voir et capturer une page de ClipClap construite, hors d’Electron, avec un faux pont Studio et des données de démonstration (bun run preview). À utiliser pour vérifier un écran modifié, faire des captures à la taille de l’app agrandie sur cet écran, choisir le parcours Electron complémentaire, produire une plaquette de revue UX/UI/DX ou montrer l'interface, avant de dire qu'un changement d'interface est fini.
---

# Vérifier l'interface

## Choisir la vérification

| Changement | Preuve à recueillir |
|---|---|
| Texte, disposition, état | Même état de démonstration à la taille de l’app agrandie, dans l’aperçu construit. |
| Clavier, dialogue, changement de fenêtre ou appel du pont | Ajouter un parcours Electron ciblé. Lire les [règles Chromium](../../rules/chromium.md) pour le focus, l’inertie et les appels système simulés. |
| Notification native, ouverture d’un dossier ou mise à jour | Distinguer l’appel vérifié sur un double du résultat observé dans l’application installée. |

## Lancer l'aperçu

```bash
bun run preview                  # construit, puis sert /studio.html et /kit.html sur le premier port libre à partir de 4173
bun run preview -- --no-build    # resservir le dernier build
PORT=4180 bun run preview        # port imposé, échoue s'il est occupé
```

Ouvre l'adresse affichée au démarrage : un autre agent peut déjà occuper 4173 avec l'interface de son worktree.

Pour le développement, `bun run dev` sert aussi les deux pages et les fixtures avec rechargement à chaud. Pour contrôler le build, utilise `bun run preview`.

Lance-le en arrière-plan : il tourne jusqu'à ce que tu l'arrêtes. Il copie le build `.output/studio` dans `.output/preview/<port>` au démarrage : après un
nouveau `bun run build`, arrête-le et relance-le, sinon tu captures l'ancienne interface. `scripts/preview/stub.js` remplace `window.studio` ;
`scripts/preview/demo.js` expose `window.studioDemo` dans la page.

## Données de démonstration

Dans la page (console, ou `eval` de ton outil de navigateur) :

| Appel | Effet |
|---|---|
| `await studioDemo.importFixture('conforme')` | importe `test/fixtures/conforme.md` par la fenêtre d'import |
| `await studioDemo.importFixture('pire-cas')` | importe un film plausible qui pousse l’interface : titre long, nom à particule, prénom de deux lettres, noms proches, longue réplique, douze scènes |
| `await studioDemo.seedProduction()` | production à mi-chemin : planches et scène 1 prêtes, vidéo 2 en échec, image 3 bloquée |
| `await studioDemo.image('Titre\|ligne 2', '#hex', '#hex')` | `File` PNG 9:16 en dégradé |
| `await studioDemo.video('#hex', '#hex', 2)` | `File` WebM 9:16 de 2 s |
| `studioDemo.drop(element, file)` | dépose un fichier sur un élément (vignette, zone de dépôt) |
| `studioDemo.button('Texte exact')` | trouve un bouton par son texte |

`/studio.html?outils=prets` (ou `installation`, `erreur`) joue l’app de bureau : l’accueil montre la préparation des comptes, « Connecter » puis « Vérifier » les rend prêts.

L'état vit dans l'IndexedDB du navigateur : pour repartir de zéro (écran d'accueil), ouvre une nouvelle session ou
un profil vierge.

## Capturer

- Taille : **celle de l’app agrandie sur cet écran**. `bun run ecran` affiche `largeur hauteur`, et `bun run preview` la rappelle
  au démarrage. Règle-la avant la première capture et redemande-la à chaque session : elle dépend de l’écran principal et du Dock
  ou de la barre des tâches. Le panneau d’un navigateur intégré est plus étroit que l’app : ne juge jamais à sa taille par défaut.
- Thème sombre (le studio l'impose). Capture la fenêtre pour ce que l'utilisateur voit
  d'abord, la page entière pour un écran long.
- Avec agent-browser : `open` l'URL, puis `set viewport <largeur> <hauteur>`, puis `eval` / `screenshot`. Dans le navigateur
  intégré : `resize_window` avec `width` et `height`. Avec Playwright : `viewport`.
- Regarde chaque capture : texte coupé ou qui passe à la ligne, deux boutons principaux, état sans mot, contraste,
  message éphémère qui masque une zone, action principale sous la ligne de flottaison.
- Juge la hiérarchie, l’ordre des actions, le cadrage, la place laissée vide, les débordements horizontaux
  et les actions masquées par un pied fixe. Ne contrôle pas de fenêtre plus petite. Pour une opération longue,
  capture aussi l’arrêt et la reprise si le double les reproduit.
- Un écran modifié qui montre un film, ses personnages ou ses scènes se capture aussi avec `pire-cas` : les textes courts de
  `conforme` cachent les débordements et les noms mal écrits.
- Lis aussi les erreurs de la console. Rapporte la taille utilisée et nomme les états non reproduits.

## Contrôler un comportement dans Electron

Pour une capture ou une revue seule, l’aperçu suffit. Il simule la liaison, les téléchargements, le dossier
de sortie, les notifications et les permissions. Pour tester ces intégrations, choisis le scénario concerné.
Dans un worktree avec les dépendances installées, construis chaque partie absente ou modifiée, puis filtre
sur le titre du test. Par exemple pour le Kit :

```bash
bun run build
bun run --cwd=desktop build
node --test --test-name-pattern='essayer les personnages du Kit' test/parcours/ecrans/kit.mjs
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

- Pour un designer, donne `Studio.html` seul (navigation au clavier, taille réelle)
  ou `Studio.png` pour la planche fixe. Cite les retours avec la référence, par exemple `P02`.
- Pour un agent, joins `REVUE.md`, `manifest.json`, `Studio.png` et les PNG et fichiers ARIA concernés.
  Pour une revue complète, transmets le dossier.
- Pour une critique et un audit archivés, utilise la [skill revue](../revue/SKILL.md) dans la session courante.
  Pour comparer les résultats existants, lance `bun run revue:historique`.

Dans `manifest.json`, chaque référence donne le composant principal,
le PNG et la représentation accessible Playwright (`.aria.yml`, page ou dialogue actif).
`fenetre` donne les dimensions de l’app agrandie, mesurées sur l’écran de la machine. Les pages longues sont entières, les dialogues et les sections ciblées sont cadrés.
Les fenêtres du système, les états transitoires et les services réels restent à vérifier séparément.

Pour ajouter une vue, reproduis son état dans `scripts/plaquette/parcours.mjs`, donne à `photo` une référence
inédite, le titre, le composant et un repère visible propre à cet état. Garde les anciennes références stables.
Pour un nouveau préfixe, complète l’ordre du catalogue et les groupes dans `scripts/plaquette/planche.mjs`.

## Visiter la vraie app avec un vrai film

Pour recueillir les remarques de l’utilisateur écran par écran, utilise plutôt la skill [studio-atelier](../studio-atelier/SKILL.md).

`bun run visite` (environ 1 min, `--no-build` pour garder le dernier build) ouvre l’app Electron masquée sur « Le garage de Tino »,
avec un faux Happy Wan. Elle suit le film jusqu’au MP4 et ouvre les volets, menus, onglets et fenêtres de chaque écran.
Résultat dans `.output/visite/` : `Studio.html`, `Studio.png` et `manifest.json`.

- Choisis la visite pour juger l’app avec de vrais contenus et de vraies étapes de production. Garde la plaquette pour les
  comptes reliés, les échanges avec l’IA, une source TikTok et le Radar rempli : la visite n’a aucun agent.
- La fin de la visite nomme chaque réglage vu mais jamais ouvert. Ajoute-le dans `scripts/essai/parcours-tino.mjs`, ou dans
  `ecartes` (`scripts/essai/visite.mjs`) avec la raison. La liste repère les `<summary>` et les éléments `aria-haspopup` : un autre
  type de bouton n’y figure pas.
- L’export en MP4 (`E04`) n’est capturé que sur un Mac Apple Silicon.
- Les images et vidéos de ce film sont produites par IA. Garde la mention du pied de planche si tu la partages.
