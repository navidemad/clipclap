---
name: studio-diagnostiquer-ia
description: Diagnostiquer dans ClipClap une liaison ACP indisponible, un refus de compte ou de quota, un modèle inattendu, un package interrompu ou un média manquant avec Claude Code, Codex ou Grok Build. Retrouver un résultat avant toute relance.
---

# Diagnostiquer une demande IA

## Situer la rupture

Lis les [règles ACP](../../rules/acp.md). Relève la version installée, le système, l’étape,
l’agent réellement choisi et le dernier message horodaté dans l’activité. Adaptation et package
peuvent utiliser deux agents différents. Sur un ancien profil, `gpt` correspond à Codex.
Distingue l’application installée, le lancement depuis les sources et l’aperçu au pont simulé.

Pour une génération, retrouve le film, la scène et la tentative concernés. Vérifie d’abord
si l’envoi a commencé, si le résultat est déjà enregistré ou si une récupération est en attente.
Si l’état est incertain, conserve la tentative et cherche la copie locale avant tout nouvel envoi.
Une reprise de collecte ne doit consommer aucune génération supplémentaire.

## Choisir le contrôle suivant

| Dernier signe observé | Où vérifier et quand s’arrêter |
|---|---|
| Outils en installation ou liaison indisponible | Distingue téléchargement, extraction et démarrage de l’hôte. Vérifie la correspondance version/empreinte, la jonction Windows et `installation.json` selon les règles ACP. Compare la rupture côté `src/lib/acp.ts` avec `scripts/acp/hote.mjs`. |
| Connexion requise ou compte incertain | Dans `scripts/acp/gardes.mjs`, distingue la connexion du CLI embarqué et le compte actif après ouverture de session. Une connexion du CLI global ne prouve rien sur l’outil embarqué. Ne collecte ni clé ni jeton. |
| Quota inclus indisponible ou dépassement possible | Identifie le contrôle qui a refusé la demande. Donne la date de réinitialisation seulement si elle est fournie. Si le coût reste incertain, arrête avant envoi. |
| Modèle ou effort inattendu | Compare le choix sauvegardé, la configuration confirmée et les options retournées par `scripts/acp/agent.mjs` pour ce modèle. |
| Package incomplet | Examine la fin de réponse, la raison d’arrêt et les sections déjà reçues. Distingue texte tronqué et titre non reconnu avec [studio-contrat-package](../studio-contrat-package/SKILL.md). |
| Image ou vidéo absente | Vérifie l’appel d’outil terminé et le fichier de la tentative. Pour Grok, contrôle le refus éventuel dans `scripts/acp/grok.mjs`. Si le fichier manque, distingue récupération, ajout manuel et nouvelle génération payante. |

## Reproduire sans facturation

Choisis le test qui isole la panne. Pour le passage par Electron, suis les
[règles Chromium](../../rules/chromium.md) et construis le Studio et le bureau au préalable.

```bash
bun run test test/acp.test.js test/grok-acp.test.js
bun run test test/acp-port.test.js test/desktop-liaison.test.js
bun run test test/packageProgress.test.js test/parse.test.js
env -u STUDIO_OUTILS_REELS node --test --test-name-pattern='après rupture' test/electron/liaison.mjs
```

Vérifie que le scénario ciblé a tourné et qu’aucune consigne n’a été renvoyée pendant la collecte.
Réserve les essais réels aux demandes qui les autorisent. Le test du vrai Codex accepte aussi
« Connexion requise » comme réponse de l’hôte. Lis la réponse avant de conclure sur l’abonnement.

Pour le créateur, donne le dernier résultat conservé, le geste précis à faire dans ClipClap
et son coût éventuel. Pour le diagnostic technique, sépare la cause démontrée, les hypothèses
et ce qui reste à vérifier sur la machine concernée. Anonymise les extraits partagés.
