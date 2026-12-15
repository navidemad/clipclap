# Studio local — versions

Ce dépôt ne contient que les installateurs et les mises à jour de l'application de bureau **Studio local**, pour Mac et Windows.
Le code source est ailleurs.

## Installer

Télécharge la dernière version dans [Releases](../../releases/latest) :

- **Mac (Apple Silicon ou Intel)** : ouvre le fichier `.dmg` et glisse **Studio local** dans **Applications**.
  Au premier lancement, macOS bloque l'app, car elle n'est pas signée par Apple. Ouvre **Réglages Système › Confidentialité et sécurité**, puis clique sur **Ouvrir quand même**. Il faut le faire une seule fois.
- **Windows** : lance le fichier `.exe`. Si Windows affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

## Mises à jour

L'app vérifie seule les nouvelles versions et propose de redémarrer quand l'une est prête.
Chaque fichier publié ici a une empreinte SHA-256, et l'index des versions est signé (ed25519).
L'app refuse tout fichier qui ne correspond pas à l'index signé.
