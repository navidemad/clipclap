# 02 · Exposer une API Studio limitée aux opérations utiles

**Contexte.** `src/lib/platform/electron.ts` recrée des ports, erreurs et téléchargements Chrome.
Le code de production interroge ensuite un téléchargement que la coquille a déjà terminé.

**Décision.** Partager les contrats TypeScript. Le preload expose `window.studio` via `contextBridge`.
Utiliser `invoke` pour les commandes, des abonnements résiliables pour la progression et un état relisible après reconnexion.
Le processus principal vérifie fenêtre, cadre principal, origine, arguments et droits sur chaque ressource.
Conserver isolation, sandbox et accès Node désactivé dans la page. Aucun canal IPC libre, chemin absolu ou programme fourni par la page.

**Transition.** Migrer par famille les ressources, réglages, notifications, sauvegardes, fichiers et appels ACP.
La boîte de dialogue native remet un identifiant opaque. Garder les anciennes clés et traduire les erreurs en français.
Retirer l’injection de `chrome`, ses types et ses doubles après le dernier consommateur, y compris dans l’aperçu.

**Sortie.** Tester le rejet d’un cadre tiers, d’une commande mal formée et d’un identifiant périmé.
Recharger dix fois sans doubler une notification. Vérifier annulation, erreur disque et sauvegarde volumineuse.
Rejouer les tests des ports et des réponses incomplètes via le nouveau contrat.

**Repli.** Rebrancher la famille concernée sur l’adaptateur pendant la transition, avec un seul exécutant par commande.
