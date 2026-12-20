# 00 · Prendre Electron 46 bêta comme référence

**Contexte.** Les PR [#3](https://github.com/navidemad/studio-tiktok/pull/3)
et [#4](https://github.com/navidemad/studio-tiktok/pull/4) traitent la fermeture, les fusibles et les versions.
Conserver leurs protections et tests.

**Décision.** Épingler [46.0.0-beta.4](https://releases.electronjs.org/release/v46.0.0-beta.4)
dans `desktop/package.json` et le verrou Bun à la racine. Utiliser ce même binaire en développement, tests et paquets.
Aligner les types sur Node 26.15.0 embarqué. Compiler la liaison ACP avec Bun AOT sur la plateforme cible.
Pour adopter une nouvelle bêta 46, comparer les changements et rejouer les essais dans une PR dédiée.
Éviter le tag flottant `beta` qui peut changer de majeure. Réévaluer 46 stable à sa sortie.

**Conséquence.** Garder electron-builder, les index signés et les numéros croissants du Studio.
Le suffixe de préversion appartient à Electron. Aucun canal public supplémentaire.
Un essai utilise le workflow sur branche et les clés jetables du test de mise à jour.

**Sortie.** Relever `process.versions` dans l’app lancée. Tester la persistance au redémarrage, la fermeture sous charge,
la mise à jour signée entre deux versions du Studio sous le même Electron, le refus d’une signature invalide et les fusibles du paquet.
Construire et vérifier les paquets Mac arm64 et Windows x64.

**Repli.** Restaurer le verrou et le binaire précédents sur une copie du profil.
Après diffusion, corriger avec une version Studio supérieure. Tester la compatibilité des données avant tout retour de moteur.
