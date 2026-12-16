# 03 · Confier la file à un processus autonome

**Contexte.** `production.svelte.ts` décide de l’ordre des tâches et mémorise déjà un identifiant avant envoi.
Une fermeture peut laisser une génération facturée dont le résultat est inconnu.

**Décision.** Le processus principal supervise un [utilityProcess](https://github.com/electron/electron/blob/v46.0.0-beta.4/docs/api/utility-process.md).
Ce moteur sans DOM ni Svelte possède la file et le seul accès en écriture à sa base.
Isoler [node:sqlite](https://github.com/nodejs/node/blob/v26.15.0/doc/api/sqlite.md) derrière un module dédié.
Cette API synchrone, encore candidate à la stabilisation, reste ainsi hors du processus principal. Garder les agents ACP dans leurs propres processus.
Commencer par une tâche de test de bout en bout avec un faux agent et un répertoire jetable.

**Règle de reprise.** Enregistrer projet, tâche, révision des entrées et identifiant de tentative avant l’appel externe.
Réserver la tâche par transaction. Distinguer attente, préparation, envoi possible, résultat à vérifier, réussite,
échec et annulation. Après une coupure, reprendre ce qui est connu comme non envoyé.
En cas de doute, rechercher la copie locale via `collect`. Sans résultat, demander une décision avant tout nouvel envoi.
Un événement tardif ne peut valider une autre tentative ou une scène modifiée.

**Sortie.** Détruire la fenêtre, terminer la tâche, recréer la fenêtre et retrouver son état.
Tuer le moteur avant et après l’envoi puis après l’écriture du résultat. Compter les appels du faux agent,
vérifier le résultat unique et l’absence de renvoi après un envoi possible. Couvrir un agent qui ignore l’arrêt.
Sur Mac, `kill()` sous Electron 46 peut envoyer `SIGTERM` sans provoquer de sortie. Attendre la fin effective
et borner l’arrêt de tout l’arbre sur les deux systèmes.

**Repli.** Désactiver le moteur d’essai. La production existante reste seule propriétaire des films réels jusqu’en 04 et 06.
