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

## Décisions du 16 décembre 2026

Le [rapport de qualification](qualification-46.md) recense les révisions, les paquets installés,
le parcours de restauration et les limites des essais.

### Garder `protocol.handle`

L’[essai sur le Kit](../../test/electron/essai-sources.mjs) alterne les deux API dans des sessions
en mémoire distinctes. Il mesure le délai de la création de la fenêtre à la résolution de `loadURL`,
sans le lancement du processus Electron. Chaque cellule donne la médiane de cinq ouvertures.
Les [journaux de la PR #29](https://github.com/navidemad/studio-tiktok/actions/runs/49715049272)
et ceux de la [PR #31](https://github.com/navidemad/studio-tiktok/actions/runs/49716515425)
contiennent les durées individuelles pour les deux systèmes.

| Système | `handle` | `registerSource` |
| --- | ---: | ---: |
| Mac arm64 CI, #29 | 417 ms | 394 ms |
| Windows x64 CI, #29 | 214 ms | 214 ms |
| Mac arm64 CI, #31 | 247 ms | 282 ms |
| Windows x64 CI, #31 | 347 ms | 339 ms |
| Mac arm64 local, contrôle final | 168 ms | 174 ms |

Les deux voies préservent `studio://app`, le contexte sécurisé, la CSP, le rendu du Kit et le type
`application/wasm`. Une ressource absente et un chemin hors du dossier produisent un rejet de `fetch`
avec `registerSource` et une réponse 404 avec `handle`. Le faible écart varie selon la machine.
Les médias, les films et les archives nécessitent déjà un traitement dynamique et des contrôles d’accès.
Conserver une seule implémentation pour cette origine. Refaire la mesure sur l’ouverture d’un projet
si le chargement des fichiers statiques devient un frein mesurable.

### Différer le modèle de langue local

Le besoin hors ligne identifié est la transcription. [Whisper en WASM](07-medias.md)
la couvre une fois les poids téléchargés. Une aide à la réécriture locale pourrait éviter l’envoi
de texte à un fournisseur, mais aucun besoin validé ne justifie aujourd’hui un modèle supplémentaire.
Avant de l’envisager, chiffrer le téléchargement, l’espace disque, la mémoire et le délai sur les
deux systèmes, tester la qualité du français et vérifier les accès réseau après installation.
Aucun modèle de langue additionnel n’a été installé ni mesuré.
