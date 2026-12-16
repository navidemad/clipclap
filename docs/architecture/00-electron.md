# 00 · Prendre Electron 46 bêta comme référence

**Contexte.** Le point de départ utilise Electron 45.7.0. Les PR [#3](https://github.com/navidemad/studio-tiktok/pull/3)
et [#4](https://github.com/navidemad/studio-tiktok/pull/4) traitent la fermeture, les fusibles et les versions.
Vérifier leur état et reprendre leur base si elles sont encore ouvertes. Conserver leurs protections et tests.

**Décision.** Épingler [46.0.0-beta.4](https://releases.electronjs.org/release/v46.0.0-beta.4)
dans `desktop/package.json` et son verrou Bun. Utiliser ce même binaire en développement, tests et paquets.
Aligner les types sur Node 26.15.0 embarqué. Garder le Node des outils ACP indépendant.
Pour adopter une nouvelle bêta 46, comparer les changements et rejouer les essais dans une PR dédiée.
Éviter le tag flottant `beta` qui peut changer de majeure. Réévaluer 46 stable à sa sortie.

**Conséquence.** Garder electron-builder, les index signés et les numéros croissants du Studio.
Le suffixe de préversion appartient à Electron. Aucun canal public supplémentaire.
Un essai utilise le workflow sur branche et les clés jetables du test de mise à jour.

**Sortie.** Relever `process.versions` dans l’app lancée. Tester l’ouverture d’un profil de test créé sous Electron 45,
la fermeture sous charge, la mise à jour signée, le refus d’une signature invalide et les fusibles du paquet.
Vérifier Mac arm64 et Windows x64. Produire aussi le paquet Mac Intel et préciser où il a été démarré.

**Repli.** Restaurer le verrou et le binaire précédents sur un profil témoin préservé.
Après diffusion, corriger avec une version Studio supérieure. Tester la compatibilité des données avant tout retour de moteur.
