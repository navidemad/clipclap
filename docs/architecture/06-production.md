# 06 · Produire plusieurs films sans dépendre de la fenêtre

**Contexte.** Les tâches se rapportent aujourd’hui au film ouvert. Le créateur doit pouvoir préparer B
sans que les résultats tardifs de A modifient B ou que la fermeture de l’interface perde une génération.

**Décision.** Transférer au moteur les dépendances, les références de continuité, les validations,
les reprises et les sorties de `production.svelte.ts`. Découper par étape, des planches à la miniature et au montage.
Isoler les traitements qui dépendent encore du DOM, notamment l’extraction des raccords et le rendu de la miniature.
Donner à chaque commande le projet et la révision concernés. Sérialiser d’abord par service et respecter
les pauses, les quotas, la confidentialité Grok et la validation explicite des images avant vidéo.
Conserver la récupération ACP. Échanger des références aux fichiers pour éviter les gros retours en base64 via la fenêtre.

**Cycle de vie.** Fermer la fenêtre laisse finir les tâches autorisées et maintient un moyen de rouvrir le Studio.
Quitter explicitement propose l’attente ou l’arrêt contrôlé. Une mise à jour attend la fin des écritures et travaux actifs.
Utiliser [powerSaveBlocker](https://www.electronjs.org/docs/latest/api/power-save-blocker) pendant le travail actif,
le libérer aussi sur erreur et réconcilier les tâches au réveil. Une machine éteinte reprendra au prochain lancement.

**Sortie.** Lancer A, ouvrir B, demander une pause, fermer, rouvrir et reprendre.
Vérifier l’attribution des résultats, le blocage avant validation et l’arrêt de la suite après annulation.
Simuler perte de connexion, crash du moteur, suppression d’un projet actif, mise à jour et sortie forcée.
Aucun processus orphelin et aucun second envoi implicite. Vérifier la réouverture depuis le système sur chaque OS.

**Repli.** Limiter le moteur à un seul film, conserver le journal des tentatives et protéger la fermeture.
Ne jamais réactiver deux files pour les mêmes demandes.
