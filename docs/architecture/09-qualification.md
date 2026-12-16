# 09 · Qualifier les paquets et décider des optimisations

**Contexte.** Un test sur le code de développement ne couvre ni les ressources installées ni la mise à jour.
Les nouvelles API d’Electron doivent démontrer leur intérêt sur le parcours du Studio.

**Décision.** Intégrer le scénario suivant aux essais sur branches, en profil jetable, avec agents simulés
et données synthétiques. Conserver les preuves de chaque étape, le commit testé et l’empreinte du paquet.

1. Installer la version témoin, créer deux films homonymes, un brouillon, une prise et une tentative incertaine.
   Appliquer une mise à jour de test signée, migrer et comparer les données. Refuser un paquet altéré.
2. Importer une source, transcrire, adapter, produire les images, attendre leur validation, produire les vidéos.
   Pendant ce parcours, changer de film, détruire la fenêtre, couper le moteur puis récupérer un résultat.
   Comparer les compteurs d’envois par tentative et vérifier l’absence de commande en double.
3. Monter, regarder le MP4, sauvegarder, restaurer sur un profil vide et comparer contenus et durées.
   Vérifier sur Mac arm64 et Windows x64. Consigner séparément les résultats sur Mac Intel.

**Expériences bornées.** Évaluer [`protocol.registerSource`](https://github.com/electron/electron/blob/v46.0.0-beta.4/docs/api/protocol.md)
sur les seuls fichiers embarqués. Mesurer le démarrage et vérifier CSP, origine, chemins refusés, types WASM et ressources absentes.
Une absence peut provoquer un rejet de `fetch` au lieu du statut 404 actuel. Conserver `protocol.handle` si le bénéfice est faible.
Pour une éventuelle IA locale, consigner le cas d’usage, le coût et la confidentialité avant toute intégration.
L’API expérimentale ne fournit pas à elle seule un modèle. Reporter l’essai si aucun besoin n’est établi.

**Sortie et repli.** Relier chaque phase aux PR et rapports correspondants. Documenter les limites des simulations,
les mesures, les choix retenus ou différés et l’essai de restauration. Désactiver les options expérimentales
en cas de régression. Vérifier sur `main` le résultat des fusions autorisées. La publication sur le canal signé reste une opération distincte.
