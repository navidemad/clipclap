# Liaison ACP du Studio

La coquille Electron lance le binaire Bun AOT compilé depuis `entree.mjs` avec les outils distribués par le canal signé. Un port correspond à une génération ou à un contrôle. Fermer le port demande l’arrêt de la session. Claude ou Codex écrit l’histoire, Codex gère les autres textes et les images, Grok Build les vidéos.

## Tester un scénario et une image avec ACP

Le prototype autonome demande Bun et Codex CLI dans le PATH, connecté avec ChatGPT. Les adaptateurs ACP sont installés à part. Le prototype et l’hôte du Studio partagent les mêmes contrôles de compte et de quota.

Depuis la racine du dépôt, après l’installation habituelle du Studio, exécuter ces commandes pour vérifier le compte ChatGPT sans générer de contenu.

```sh
bun install --cwd scripts/acp --ignore-scripts --frozen-lockfile
bun scripts/acp/poc.mjs --verifier
```

Pour utiliser le quota inclus, fournir une planche PNG de Poirina et un **nouveau dossier hors du dépôt**.

```sh
bun scripts/acp/poc.mjs --generer ~/Images/poirina.png ~/Desktop/essai-acp
```

1. Codex reçoit le brief fictif et un exemple de format. Il écrit une scène de six secondes en français. Le fichier `scenario.md` est conservé même si le lecteur du Studio refuse la scène.
2. Si `previewPackage` reconnaît une scène complète, Codex reçoit son prompt image et la planche en entrée ACP. Le client attend le bloc image de l’outil natif et enregistre `image.png`. Il ignore les chemins de fichiers dans les réponses.
3. `controle.json` récapitule les pourcentages de quota avant et après chaque tour et les dimensions du PNG. Ces compteurs peuvent aussi refléter les autres sessions du compte.

## Limites

- Les CLI s’exécutent localement et les contenus sont envoyés aux services des deux éditeurs. Les CLI peuvent conserver un historique, des journaux ou des images. Utiliser uniquement des données autorisées pour ces comptes.
- Le client filtre les variables d’environnement et vérifie le mode de connexion des CLI. Après `session/new`, il consulte `auth/status` et `quota/status`. Codex peut répondre `unknown` avant l’ouverture de la session.
- Le client exige du quota inclus et les crédits additionnels Codex épuisés. Le solde doit être nul. Pour le seul compte `ChatGPT Go`, accepter aussi un unique groupe `credits` avec `state: exhausted` et `meters: []`. Un groupe absent, un état inconnu ou un compteur de solde incomplet bloque la demande. Il ne modifie aucun réglage de facturation et ne tente aucune relance automatique. Ces contrôles ponctuels ne prouvent pas le montant facturé.
- Un contrôle réussi rend aussi `quota` : pour chaque limite, le pourcentage utilisé, la durée en heures et la date de renouvellement. Les informations de quota utilisent une extension expérimentale d’ACP. La détection du compte ChatGPT et le titre de l’outil image dépendent des versions des adaptateurs. Les tests Vitest sont hors ligne.
- Le brief réduit teste le passage d’une scène du texte à l’image. Le 14 décembre 2026, dans un profil temporaire de Chrome for Testing sur Mac, le Studio a reçu une adaptation avec le metaprompt complet. Sur une scène importée séparément, Codex a produit un PNG avec une référence. Après réouverture, la récupération par identifiant a rendu les mêmes octets. Les lots, le film complet, Windows et Brave restent à tester avec ACP.

Voir les règles de consommation de [Codex](https://developers.openai.com/codex/pricing/).

## Écriture par Claude

Le destinataire `claude` accepte un contrôle de compte, un catalogue de modèles (`check: true` avec `writing`) et les demandes de texte avec images de référence. L’hôte relance son binaire avec `--adaptateur-claude`, qui lance le Claude Code des outils. La session n’a aucun outil, aucun réglage ni serveur MCP du poste et n’est pas enregistrée. Le client exige une connexion par abonnement claude.ai, du quota inclus et un dépassement (`extra_usage`) indisponible. Sans modèle choisi, il demande `opus`. Une limite hebdomadaire atteinte pour Opus bloque la demande, sans changer de modèle.

## Écriture par Codex

Le destinataire natif `codex-text` utilise le même compte que `codex` avec la génération d’images désactivée. Il accepte le contrôle de compte et les demandes de texte avec images de référence. Il renvoie le Markdown par fragments, y compris un tour coupé à reprendre. Garder les deux noms distincts. Un ancien hôte rejette le destinataire inconnu avant envoi, alors qu’il ignorerait un champ ajouté à une commande image.

## Modèles et réflexion

Avec les adaptateurs épinglés (vérifié le 15 décembre 2026), lire les options de catégorie `model` et `thought_level` après `session/new`. Utiliser l’identifiant fourni par la session. Relire la liste après chaque `session/set_config_option`. `check: true` avec `writing` renvoie un catalogue sans envoyer de prompt. Le modèle sélectionné et ses niveaux restent propres à la session. Contrôler à nouveau avant chaque envoi.

Pour un choix explicite, utiliser `codex-write` afin qu’un ancien hôte refuse la commande. Le profil de départ peut transmettre une cible indicative aux anciennes commandes texte. Les anciennes liaisons conservent alors leurs valeurs habituelles.

## Vidéo avec Grok Build

L’installateur décompresse le binaire officiel 1.0.112 dans le dossier du programme et propose la connexion avec `grok login`. L’hôte lance `grok agent stdio` dans un dossier temporaire par scène. Le client exige la connexion Grok, un abonnement avec quota disponible, un plafond de dépassement et un solde prépayé nuls et aucune recharge automatique. Le mode zéro rétention bloque la demande avant l’envoi. Le Studio ne modifie aucun de ces réglages. Grok peut conserver les échanges et les médias dans son historique.

Envoyer `agent: 'grok'` avec `check: true`, ou un UUID `id`, le texte, la durée entière en secondes (1 à 15) et les images. Pour une image seule et 6 ou 10 secondes, utiliser `image_to_video`. Sinon, demander `reference_to_video` avec la première image fixée et au plus 14 références. Vérifier les paramètres annoncés dans le premier appel d’outil et refuser les autres appels. Lire uniquement `videos/1.mp4` de la session créée. Comme pour Codex, `collect` reprend la copie de secours sans contacter le service.
