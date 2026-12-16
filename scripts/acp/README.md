# Liaison ACP du Studio

L’hôte `fr.studio.acp` ne démarre qu’à la demande de l’extension autorisée. Un port correspond à une génération ou à un contrôle. La fermeture du port demande l’arrêt de la session. Le contenu transite par les tubes de la messagerie native, sans écoute réseau locale. Les CLI communiquent avec les services distants.

## Dans l’application de bureau

L’hôte `hote.mjs` est encore lancé par la messagerie native de l’ancienne extension, figée dans le dépôt d’origine.
La prochaine étape de l’application le lancera depuis la coquille `desktop/`, avec les outils (Node, adaptateurs,
CLI) livrés par un canal de mise à jour signé. L’installateur par messagerie native n’est plus maintenu ici.

## Tester un scénario et une image avec ACP

Prototype autonome vérifié sur macOS avec Bun 1.4.5, Node 26, Claude Code 2.1.346 et Codex CLI 0.177.4.
Les deux CLI doivent être dans le PATH et déjà connectés avec Claude et ChatGPT.
Les adaptateurs ACP sont installés à part. Le prototype et l’hôte du Studio partagent les mêmes contrôles de compte et de quota.

Depuis la racine du dépôt, après l’installation habituelle du Studio, exécuter ces commandes pour vérifier les deux comptes sans générer de contenu.

```sh
bun install --cwd scripts/acp --ignore-scripts --frozen-lockfile
bun scripts/acp/poc.mjs --verifier
```

Pour utiliser le quota inclus, fournir une planche PNG de Poirina et un **nouveau dossier hors du dépôt**.

```sh
bun scripts/acp/poc.mjs --generer ~/Images/poirina.png ~/Desktop/essai-acp
```

1. Claude reçoit le brief fictif et un exemple de format. Il écrit une scène de six secondes en français. Le fichier `scenario.md` est conservé même si le lecteur du Studio refuse la scène.
2. Si `previewPackage` reconnaît une scène complète, Codex reçoit son prompt image et la planche en entrée ACP. Le client attend le bloc image de l’outil natif et enregistre `image.png`. Il ignore les chemins de fichiers dans les réponses.
3. `controle.json` récapitule les pourcentages de quota avant et après chaque tour et les dimensions du PNG. Ces compteurs peuvent aussi refléter les autres sessions du compte.

## Limites

- Les CLI s’exécutent localement et les contenus sont envoyés aux services des deux éditeurs. Les CLI peuvent conserver un historique, des journaux ou des images. Utiliser uniquement des données autorisées pour ces comptes.
- Le client filtre les variables d’environnement et vérifie le mode de connexion des CLI. Après `session/new`, il consulte `auth/status` et `quota/status`. Codex peut répondre `unknown` avant l’ouverture de la session.
- Le client exige du quota inclus, les dépassements Claude indisponibles et les crédits additionnels Codex épuisés. Le solde doit être nul. Pour le seul compte `ChatGPT Go`, accepter aussi un unique groupe `credits` avec `state: exhausted` et `meters: []`. Un groupe absent, un état inconnu ou un compteur de solde incomplet bloque la demande. Il ne modifie aucun réglage de facturation et ne tente aucune relance automatique. Ces contrôles ponctuels ne prouvent pas le montant facturé.
- Les informations de quota utilisent une extension expérimentale d’ACP. La détection du compte ChatGPT et le titre de l’outil image dépendent des versions des adaptateurs. Les tests Vitest sont hors ligne.
- Le brief réduit teste le passage d’une scène entre agents. Le 14 décembre 2026, dans un profil temporaire de Chrome for Testing sur Mac, le Studio a reçu une adaptation avec le metaprompt complet. Sur une scène importée séparément, Codex a produit un PNG avec une référence. Après réouverture, la récupération par identifiant a rendu les mêmes octets. Les lots, le film complet, Windows et Brave restent à tester avec ACP.

Voir les règles de consommation de [Claude](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan) et de [Codex](https://developers.openai.com/codex/pricing/).

## Écriture par Codex

Le destinataire natif `codex-text` utilise le même compte que `codex` avec la génération d’images désactivée. Il accepte le contrôle de compte et les demandes de texte avec images de référence. Il renvoie le Markdown par fragments comme `claude`, y compris un tour coupé à reprendre. Garder les deux noms distincts. Un ancien hôte rejette le destinataire inconnu avant envoi, alors qu’il ignorerait un champ ajouté à une commande image.

## Modèles et réflexion

Avec les adaptateurs épinglés (vérifié le 15 décembre 2026), lire les options de catégorie `model` et `thought_level` après `session/new`. Utiliser l’identifiant fourni par la session. Relire la liste après chaque `session/set_config_option`. `check: true` avec `writing` renvoie un catalogue sans envoyer de prompt. Le modèle sélectionné et ses niveaux restent propres à la session. Contrôler à nouveau avant chaque envoi.

Pour un choix explicite, utiliser `claude-write` ou `codex-write` afin qu’un ancien hôte refuse la commande. Le profil de départ peut transmettre une cible indicative aux anciennes commandes texte. Les anciennes liaisons conservent alors leurs valeurs habituelles.

## Vidéo avec Grok Build

L’installateur décompresse le binaire officiel 1.0.112 dans le dossier du programme et propose la connexion avec `grok login`. L’hôte lance `grok agent stdio` dans un dossier temporaire par scène. Le client exige la connexion Grok, un abonnement avec quota disponible, un plafond de dépassement et un solde prépayé nuls et aucune recharge automatique. Le mode zéro rétention bloque la demande avant l’envoi. Le Studio ne modifie aucun de ces réglages. Grok peut conserver les échanges et les médias dans son historique.

Envoyer `agent: 'grok'` avec `check: true`, ou un UUID `id`, le texte, la durée entière en secondes (1 à 15) et les images. Pour une image seule et 6 ou 10 secondes, utiliser `image_to_video`. Sinon, demander `reference_to_video` avec la première image fixée et au plus 14 références. Vérifier les paramètres annoncés dans le premier appel d’outil et refuser les autres appels. Lire uniquement `videos/1.mp4` de la session créée. Comme pour Codex, `collect` reprend la copie de secours sans contacter le service.
