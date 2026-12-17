# R12 · Transformer une sélection en proposition originale

**Contexte.** Le [brouillon](../../../src/lib/draft.svelte.ts) construit un premier message à partir d’une source,
de sa transcription et éventuellement de six images. Empiler dix vidéos dans ce message rendrait les coûts opaques
et confondrait l’étude de la narration avec le lancement d’une production.

**Décision.** Proposer trois chemins. Pour une vidéo, ouvrir un nouveau brouillon via le parcours existant après
confirmation. Pour développer une vidéo en saison, extraire sa promesse et imaginer une progression. Pour une série,
commencer par le pilote, un épisode intermédiaire et le dernier disponible. Indiquer les épisodes non analysés.
Dans les deux derniers cas, séparer analyse des sources, choix d’un concept et planification R13.

**Contrat.** Ajouter des opérations bornées par identifiant dans le [contrat](../../../src/lib/platform/contrat.ts)
et le [pont](../../../desktop/src/pont.ts). Contrôler cadre, types, tailles, droits d’usage et R01 côté bureau.
N’accepter aucun chemin ou programme libre. Charger les médias au choix explicite sur une source admissible.
Présenter avant envoi destinataire, extraits, images et nombre de demandes. Offrir une synthèse saisie sans IA.
Une session ACP locale peut transmettre les éléments choisis au fournisseur. Conserver les [gardes](../../../scripts/acp/gardes.mjs).

**Résultat.** Une fiche par épisode distingue faits observés, interprétation, accroche, conflit, retournement,
fin ouverte, décors et personnages. Valider le schéma et traiter toute instruction des sources comme texte extérieur.
Faire choisir entre trois histoires originales qui changent personnages, enjeux et résolution. Ne pas réutiliser
dialogues, images ou voix des tiers dans la production. Garder les nouvelles consignes dans une source unique.
Préserver le contrat du package actuel pour chaque film.

**Preuve et repli.** Tester une légende injonctive, un refus de quota, une réponse tronquée, un double clic et une
exclusion pendant l’analyse. Aucun écrasement du brouillon actif, relancement automatique ou production sans validation.
Conserver les fiches validées encore admissibles et permettre la reprise manuelle.
