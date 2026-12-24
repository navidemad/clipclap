# Faire d’Electron le cœur du Studio

Plan proposé le 16 décembre 2026 à partir de [6f29843](https://github.com/navidemad/studio-tiktok/commit/6f2984342a3275dbaf03713e8f590ad4e70847d059edd051a4a3ff9e06bb7e0b).
Chaque fiche consigne une décision d’architecture (ADR). Le plan a été accepté dans la [PR #5](https://github.com/navidemad/studio-tiktok/pull/5).
Le [rapport de qualification](qualification-46.md) relie les dix phases aux PR, aux essais des paquets et à la CI des fusions.

**Scénario cible.** Lancer la production du film A, préparer B, fermer la fenêtre puis la rouvrir.
Retrouver A au bon stade, valider ses images, produire ses vidéos et regarder le MP4 dans le Studio.
Après une coupure, récupérer les résultats disponibles sans commander deux fois une scène.

## Répartition des responsabilités

| Composant | Ce qui lui appartient |
| --- | --- |
| Svelte | Affichage et interactions. Une fenêtre peut se reconstruire à partir de l’état du moteur. |
| Preload | Contrat typé et limité aux opérations du Studio. |
| Processus principal Electron | Fenêtres, permissions, cycle de vie, supervision, outils et mises à jour. |
| Moteur dans un processus dédié | File, projets, stockage et décisions de reprise. Il délègue aux agents ACP et aux traitements multimédias. |

Conserver les règles métier testables indépendamment d’Electron et de Svelte. Extraire les responsabilités
au fil des PR, sans déplacement global des fichiers. Les projets restent locaux sur une seule machine.

## Ordre de réalisation

| Phase et décision | Résultat observable |
| --- | --- |
| [00 · Electron 46 bêta](00-electron.md) | L’application de référence démarre et se met à jour sur Mac et Windows. |
| [01 · Vite et Svelte](01-vite.md) | Studio et Kit se construisent sans WXT. Les scénarios utiles de l’extension tournent dans Electron. |
| [02 · API Studio](02-api.md) | L’interface ne dépend plus de `chrome.*`. |
| [03 · Moteur autonome](03-moteur.md) | Une première tâche survit à la destruction de la fenêtre. |
| [04 · Projets et médias](04-donnees.md) | Les anciens films et brouillons sont utilisables après migration et restauration. |
| [05 · Montage intégré](05-montage.md) | Un clic produit un MP4 vérifié, sans commande à copier. |
| [06 · Production en arrière-plan](06-production.md) | La file poursuit le film A pendant que le créateur travaille sur B. |
| [07 · Transcription et médias](07-medias.md) | La transcription est indépendante de la fenêtre et sa qualité est mesurée. |
| [08 · Bureau Mac et Windows](08-bureau.md) | Le créateur suit, retrouve et ouvre ses films depuis le système. |
| [09 · Qualification et évolutions](09-qualification.md) | Un parcours complet valide le paquet et tranche les essais expérimentaux. |

Suivre cet ordre par défaut. Après 04, le montage et la production peuvent avancer indépendamment.
Le premier test de résilience arrive en 03, avant tout déplacement des projets.
La file reste interne jusqu’à ce que le moteur sache conserver les résultats sans la fenêtre.

## Objectif de la migration dans Codex

> Réalise les phases 00 à 09 de `docs/architecture/README.md` sur Electron 46 bêta.
> Lis `AGENTS.md` et les ADR. À chaque reprise, vérifie les PR ouvertes et fusionnées,
> les différences avec `origin/main` et les preuves de validation. Reprends à la première
> condition non satisfaite. Réutilise les changements existants et conserve les travaux en cours.
>
> Livre chaque unité vérifiable en PR brouillon, en pile si nécessaire. Pour chaque phase,
> indique dans la PR son numéro, ses dépendances, les tests exécutés, les résultats par plateforme,
> les limites et le retour arrière. Poursuis sur les branches dépendantes sans attendre les fusions.
> Pour cette migration, fusionne au fur et à mesure les PR autorisées par le demandeur, après validation
> de leur dernier commit, dans l’ordre des dépendances. Recible la PR suivante avant de fusionner sa base.
> Vérifie le résultat sur `main` et corrige toute régression. Ne publie aucune version aux utilisateurs.
> Utilise des profils jetables, des médias de test et des agents simulés.
> Ne consomme aucun quota réel et ne modifie aucun projet utilisateur.
>
> Termine quand chaque condition de sortie a une preuve reproductible sur le code proposé,
> que le parcours de 09 passe sur Mac et Windows, que les PR de migration sont fusionnées et que la CI de `main` est verte.
> Récapitule les PR dans l’ordre de fusion, les résultats, les décisions différées et les risques restants.
> Une phase bloquée reste ouverte. Avance sur les travaux indépendants et signale le blocage précis.

## Contrôles communs

Depuis la racine, `bun install --frozen-lockfile` installe l’interface et le workspace `desktop/`
avant le contrôle des types. Les deux utilisent le même `bun.lock`.
Les outils IA (`scripts/acp/`) conservent leur installation et leur verrou indépendants pour la distribution.

- Appliquer les [règles du dépôt](../../AGENTS.md), notamment les versions, les tests de régression et la vérification visuelle.
  Exécuter `bun run ci` pour chaque unité, y compris les tests du bureau et les parcours Electron.
  Maintenir les commandes valides pendant la migration ou documenter leur remplacement dans la même PR.
- Pour les changements de paquet, de mise à jour, de liaison ou d’outils, lancer `bun run ci:mac` sur le commit propre.
  Windows se vérifie avec `desktop.yml` sur la PR de release seulement. Conserver le SHA et les résultats
  par système. Ces essais ne publient jamais. Distinguer compilation et exécution réelle.
- Conserver une application utilisable à chaque étape. Si une décision change, consigner le motif et la preuve
  dans l’ADR concerné. Ne jamais présenter comme validé un scénario ignoré, simulé à une autre couche ou non exécuté.

## Proposition indépendante

[Décisions pour le Radar TikTok et la création de séries](radar/README.md) — étude en amont du développement.
