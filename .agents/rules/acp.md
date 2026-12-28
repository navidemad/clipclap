---
paths:
  - "scripts/acp/**"
  - "src/lib/{acp,acpMedia,accounts,erreurs,tiktok}.ts"
  - "desktop/src/{liaison,comptes,generations,higgsfield,dreamina,outils,services}.ts"
  - "test/{accounts,acp,acp-port,desktop-liaison,dreamina,grok-acp,seedance,tiktok-acp}.test.js"
  - "test/electron/{liaison,faux-dreamina,faux-higgsfield,tino}.mjs"
---

# Liaison locale et agents IA

## Comptes et génération

- **ACP** (vérifié le 14 décembre 2026) : le port natif de `src/lib/acp.ts` lance `scripts/acp/hote.mjs`.
  Conserver le contrôle des abonnements après `session/new` (Codex peut répondre `unknown` avant).
  Pour tester le metaprompt complet, prévoir plus de trois minutes et vérifier les résultats avant toute relance.
  Confirmer la sélection via `session/set_config_option` et relire les niveaux de réflexion renvoyés,
  qui dépendent du modèle chez Codex.
  Grok Build 1.0.112 (vérifié le 15 décembre 2026) peut terminer avec `end_turn` après un refus vidéo
  en mode zéro rétention. Contrôler la confidentialité avant envoi et attendre l’outil terminé et le MP4.
  Limiter la permission à `allow-once` pour l’appel vidéo de la scène et ses fichiers temporaires.
  Les clés de stockage historiques `gpt` désignent désormais la voie Codex.
- **Codes d’erreur** (vérifié le 24 décembre 2026) : la source donne un code (`CodeErreur` dans `contrat.ts`) avec sa phrase, et seul ce
  code choisit le bouton (`remedies`) et l’état du compte (`verdict`). Ne pas relire une phrase pour en déduire un geste. Côté liaison,
  lever `ErreurSure` (`scripts/acp/gardes.mjs`) : toute autre erreur devient « Échec de la liaison ACP », car celles des SDK peuvent
  contenir le prompt. Electron ne transmet que le texte d’une erreur : un échec qui a besoin de son code revient comme une réponse
  (`PrixMagi`). `codeAncien` (`src/lib/erreurs.ts`) ne sert qu’aux films enregistrés avant les codes.
- **IA d’écriture** (vérifié le 23 décembre 2026) : `writingTask` suit le réglage `writer` (Claude ou ChatGPT) pour
  l’adaptation, les modifications, les accroches et fins et le scénario. `chatgptTask` garde les images et les autres
  demandes de texte chez Codex. Sans choix enregistré, `defaultWriter` prend Claude sur Mac et ChatGPT ailleurs.
  Ne pas écrire ce défaut dans les réglages, une sauvegarde du Mac l’imposerait sous Windows.
  Jusqu’au 16 décembre 2026 (#104), le choix se faisait par étape et `adaptationWriter`, `changeWriter` et `packageWriter`
  enregistraient ce défaut même sans choix de l’utilisateur, Windows compris. Continuer de les effacer sans les convertir en `writer`.
  Une tâche commencée garde son IA et son modèle jusqu’à la dernière suite. Un échec ne passe jamais à l’autre service.
- **Scénario compact** (vérifié le 28 décembre 2026) : le lecteur accepte un bloc non vide même avec un repère brut.
  Développer chaque réponse avec le guide de la demande avant l’historique, le HTML et les relances. Ne jamais
  appliquer le guide du jour à un film enregistré. Les 4 planches et 9 images de Tino fixent les suffixes attendus.
- **Claude** (vérifié le 23 décembre 2026) : demander `opus` explicitement. Avec Claude Code 2.1.354, `default` annonçait
  Opus 5.5 sur un compte Team alors que `opus` donnait Opus 5.6. Les versions antérieures à la 2.1.354 ne le connaissent pas.
  L’adaptateur n’exporte que sa bibliothèque : `entree.mjs` importe son `dist/index.js` par chemin.
- **Confidentialité de Grok** (documentation lue le 27 décembre 2026, parcours réel non essayé) : `grok login` connecte
  sans ouvrir Grok Build. Il faut ensuite lancer `grok`, taper `/privacy` et choisir « Opt in » pour que les vidéos marchent.
  Les étapes vivent dans `ConfidentialiteGrok.svelte`, avec ce que Grok peut alors conserver.
- **Vidéo Grok** (vérifié le 15 décembre 2026) : la génération passe uniquement par ACP.
  Grok Build 1.0.112 ajoute `variant: ImageToVideo` lors de la mise à jour et de la demande de permission
  pour `image_to_video` (vérifié le 18 décembre 2026). Garder le JSON initial sans ce champ.
- **Higgsfield** (doc lue le 23 décembre 2026, jamais essayé avec un vrai compte) : API HTTP payante, pas un agent ACP.
  La clé `ID:SECRET` vient de l’utilisateur, est chiffrée par `safeStorage` et ne quitte pas la coquille (`desktop/src/higgsfield.ts`).
  `POST /estimate/<modèle>` donne le prix sans générer et sert à vérifier la clé. Hors paquet, `STUDIO_HIGGSFIELD`
  désigne un faux serveur. Aucun test ne doit joindre la vraie API : chaque vidéo est facturée.
  Dans un essai Electron, remplacer aussi `safeStorage`, sinon macOS peut demander l’accès au trousseau.
- **Faux Higgsfield** (vérifié le 27 décembre 2026) : `test/electron/faux-higgsfield.mjs` suit les étapes d’Happy Wan (tarif, dépôt, commande,
  `queued`, `in_progress`, fin, MP4), refuse une demande mal formée et compte ce qui aurait été facturé. S’en servir pour tout nouvel
  essai au lieu d’écrire un serveur. Il n’accepte que `CLE_ESSAI` et ne contient aucun appel vers l’extérieur : ne jamais lui ajouter
  de relais vers la vraie API. `etapes` et `panne()` choisissent l’étape ou la coupure à jouer. `bun run app:simulee` ouvre l’app dessus
  avec « Le garage de Tino » (`test/fixtures/garage-de-tino`), un vrai film à 9 scènes et ses prompts, pour cliquer chaque étape.
  Il reproduit le contrat connu, pas un changement d’API ni la qualité des vidéos : une réponse réelle nouvelle se reporte ici.
- **Quota restant** (vérifié le 27 décembre 2026 sur de vrais comptes) : un contrôle réussi rend `quota`, une mesure par limite
  (`utilise` en %, `heures`, `fin`), et rien d’autre du compte. Claude donne 5 heures et la semaine, ChatGPT la semaine.
  Grok donne la semaine, mais omet `creditUsagePercent` après le renouvellement, jusqu’à la première consommation. Son journal passe de 100
  à l’absence et n’écrit jamais 0 : pendant `currentPeriod`, l’absence vaut donc 0 % utilisé, ailleurs elle reste inconnue et bloque l’envoi.
  Aucune vidéo n’a encore été lancée dans cet état. L’API d’Higgsfield n’a pas de solde (doc lue le même jour) :
  `GET /models/usage` ne donne que des dépenses estimées, en retard.
- **Magi 2 n’est plus proposé** (28 décembre 2026) : un ancien réglage `magi` passe à `wan`, qui utilise la même clé. `magi` reste connu partout
  où une vidéo déjà demandée se nomme, se récupère ou se chiffre (`Site`, `MODELES`, bilan). Ne l’ajoute pas à `moteursVideo`.
- **Accès à Magi 2** (vérifié le 23 décembre 2026) : un compte crédité sans offre Enterprise reçoit 403 `model_unavailable`,
  même pour une estimation. Une clé fausse donne 401. La page d’un modèle l’annonce par `availability_state` (`available` ou
  `contact_sales`) : la lire avant de choisir un modèle Higgsfield. La clé se vérifie donc avec Happy Wan, ouvert à tous.
- **Happy Wan** (doc du 23 décembre 2026) : mêmes champs que Magi 2, 2 à 45 s, 50 images, 0,05 / 0,10 / 0,20 $ par seconde
  en 480p / 720p / 1080p. Réglage `definitionWan` : 720p, agrandi en 1080p au montage, ou
  480p pour les essais. Le 1080p natif, deux fois plus cher, n’est pas proposé. Elle est figée avec le prix confirmé. Le guide d’Alibaba cite les images par `@Image1`.
  Vérifié le 23 décembre 2026 sur `text-to-video` : `/estimate` rend `{type: 'description', pricing_description}`, le tarif en
  anglais, et non le `usd` de la doc. `tarifDecrit` en tire le prix et refuse tout montant ou pourcentage inconnu.
- **Coût réel Higgsfield** (vérifié le 27 décembre 2026 avec une vraie clé) : `/estimate` ignore les promotions, le statut d'une demande n'a pas
  de prix. `GET /models/usage` donne le débit, promotion déduite : 3,6450 $ pour 10 vidéos estimées à 8,10 $, comme l'historique du compte.
  Il regroupe par heure UTC du début et par modèle, sans détail par vidéo. `coutsReels` (`desktop/src/couts.ts`) partage ce total selon le prix
  accepté, seulement si le nombre de vidéos concorde. Dans le doute, le prix accepté reste, noté « au plus ». Ne jamais écrire une remise en dur.
  La doc prévient d'un retard possible : le relevé se relit à l'ouverture du film et de l'activité, tant que la trace de 8 jours existe.
- **Production Higgsfield (Happy Wan et Magi 2)** : la page `atelier` prépare la scène, la coquille envoie (`Higgsfield.creer`) et attend (`suivre`).
  La fenêtre n’a pas ces deux appels. Un ordre part avec les prix confirmés (`OrdreProduction.prix`) : leur présence
  choisit le modèle, pas le réglage lu plus tard. Le moteur SQLite inscrit la tentative avant l’envoi, comme pour l’ACP.
  L’identifiant de tentative sert de clé d’idempotence. Ne jamais en créer un nouveau pour rejouer un envoi sans réponse.
  L’adresse de suivi est gardée 8 jours dans `reglages.json` (`demandesHiggsfield`). Une réponse perdue reste « incertaine » :
  la dire refusée ferait payer deux fois. Seuls `failed`, `nsfw` et `canceled` libèrent la scène.
  Le dépôt d’une image reprend `upload_headers` sans doubler `Content-Type`, qui est signé (doc relue le 23 décembre 2026).
  Dans un essai, servir un vrai MP4 : Chromium refuse un WebM annoncé `video/mp4` (vérifié le 23 décembre 2026).
- **Dreamina** (contrat lu le 28 décembre 2026 dans `dreamina-canvas` 1.6.0, `schema` et notice officielle ; **jamais essayé avec un vrai compte**) : Seedance passe
  par l’outil officiel en ligne de commande, pas par ACP ni HTTP (`desktop/src/dreamina.ts`). Il se télécharge au clic sur « Connecter Dreamina », avec une empreinte
  épinglée : Dreamina n’en publie pas. Pour changer de version, relever les deux empreintes, la signature ByteDance et la notarisation, puis relire `schema`.
  Réponse sur stdout, erreur sur **stderr**. Les codes de sortie 2, 10, 11 et 13 disent que rien n’est parti, le code 1 ne le dit pas : relire `operation status`, sans renvoyer.
  Le jeton reste dans le trousseau du système. Le prix est en crédits, plafonné par le service (`node confirm --credit-ceiling`) au dernier devis, celui du bilan, et un devis de zéro crédit est valide.
  Un devis exige une image : une image grise garde le même mode que le vrai envoi (`m2v`). `--submit-id` est l’identifiant de la tentative : le rejouer ne paie pas deux fois.
  Un échec ne dit pas si les crédits sont rendus (`payee: 'inconnu'`) : la ligne reste au bilan. La révision SQLite garde le préfixe `magi:`, commun aux vidéos payées à l’unité.
  Une connexion déjà ouverte rend `reused` sans page : changer de compte passe par `auth logout`. Le compte est noté avec chaque demande, et le catalogue se relit à chaque contrôle.
  `demandesDreamina` n’oublie après 30 jours que les vidéos reçues ou ratées : sans sa trace, une vidéo payée ne se récupère plus. Avant `node run`, toute erreur revient en `refusee` :
  une exception du pont se lit comme un envoi sans réponse et inscrit une dépense.
  À confirmer avec un vrai compte : l’identifiant `seedance_2.5` (lu dans deux dépôts tiers), l’offre exigée (bêta de l’outil annoncée pour « Advanced »),
  l’ouverture en France, le son sans option et la durée d’une vidéo. Le catalogue du compte (`model ls`) tranche avant tout devis.
- **Panne Dreamina chez un créateur** (28 décembre 2026) : lui demander Debug → « Copier le rapport ». Chaque commande y laisse une ligne (`desktop/src/trace-dreamina.ts`), gardée
  dans `journal.log` après un arrêt : code de sortie, raison, forme de la réponse. La ligne `model ls` donne les vrais noms de modèles et leurs options, à comparer à `MODELE`.
  Une nouvelle réponse à lire passe par `lancer`, qui l’écrit. N’ajouter un champ à `LISIBLES` que si son texte vient toujours de Dreamina.
- **Faux Dreamina** (28 décembre 2026) : `test/electron/faux-dreamina.mjs` rejoue ces commandes, refuse toute option inconnue et compte ce qui serait payé. Hors paquet,
  `STUDIO_DREAMINA` le désigne et rien n’est téléchargé. Il ne contient aucun appel extérieur : ne jamais lui en ajouter. Aucun test ne doit lancer le vrai outil.
- **Images Codex** (vérifié le 27 décembre 2026 avec des doubles) : le port ACP reste occupé jusqu’au PNG.
  Seul l’atelier peut autoriser deux tentatives `acp:duo:` du même film. Garder les annulations et les reprises
  d’écriture par identifiant. Le quota avant envoi ne réserve rien. Relire le quota après et garder le PNG même si la suite est bloquée.
- **Format des images Codex** (relevé le 28 décembre 2026, Codex 0.180.0) : `image_gen` n’expose aucun réglage de taille, le texte seul fixe
  le format. Sur trois films, une scène sur 17 et 8 planches sur 12 étaient sorties en 1024 × 1536 (2:3) au lieu de 941 × 1672, alors que
  leur consigne citait le 9:16. `demandeImage` (`scripts/acp/protocole.mjs`) le fait donc annoncer en tête. Gain pas encore mesuré.
- **Vidéos Higgsfield** (vérifié le 28 décembre 2026 avec le faux serveur) : jusqu’à quatre suivis Happy Wan
  sur accord pour le lot, chacun avec son identifiant. La quatrième place exige le minimum du devis initial,
  sans sauter la première scène prête. MAGI-2 reste en série. Seul `sent` après acceptation
  libère la main pendant le suivi. `storeMedia` remplace tout l’état après écriture. Sérialiser préparation et réception,
  puis retrouver la dépense par sortie dans le bilan courant. Un refus peut avoir décalé les lignes.
  Dans `bilan.demandes[].tempsWan`, les états sont datés depuis le début de chaque suivi, à la première observation.
  Un état absent a pu passer entre deux lectures. Garder la récupération séparée pour exclure le temps hors ligne
  (vérifié le 28 décembre 2026 avec le faux serveur).
- **Relecture de l’histoire** (`src/public/prompt-relecture-histoire.txt`, `relectureHistoire.ts`) : l’IA d’écriture reçoit les versions
  de la proposition, la transcription et les réglages, sans le metaprompt. Une histoire déjà retouchée ainsi le dit (`deja_relue`) :
  deux points au plus, pour ne pas tourner en rond. Essayé sur les trois versions de l’épisode 1 de Tino avec Claude Opus (décembre 2026).
  Elle juge aussi le milieu : sur l’histoire de Tino, l’ancienne consigne n’a jamais vu que la vraie menace arrivait à 38 s sur 75,
  la nouvelle l’a dit en premier (deux essais chacune, Claude Opus, 28 décembre 2026).
  Sur « La Consigne », l’ancienne laissait le casier interdit s’ouvrir entre deux scènes et gardait « T’as perdu ta place » juste avant
  « Lui aussi, il a ouvert. ». La nouvelle montre l’ouverture et coupe la menace faible, quatre essais sur quatre, Tino toujours vu deux
  sur deux (Claude Opus, 28 décembre 2026). Sans l’idée du créateur dans `reglages`, elle réécrivait la dernière réplique imposée.
- **Scène trop pleine** (`src/lib/chargeScenes.ts`, 28 décembre 2026) : le temps de parole se calcule, il ne se demande pas à l’IA, qui
  l’oublie dès qu’elle a deux points plus graves. Au-delà de 85 % de la durée, l’écran Histoire le dit avant la validation et la retouche
  demande où prendre les secondes. Une réponse de retouche ne redonne ni les fiches ni toutes les durées : `chargeScenes` les reprend
  dans les versions précédentes, et se tait dans le doute. À l’écriture, quatre propositions sur huit débordaient avec l’ancien guide,
  aucune sur douze avec le nouveau (trois versions du guide essayées, Claude Opus).
- **Relecture des images** (`src/public/prompt-relecture.txt`, `relectureImages.ts`) : l’IA d’écriture reçoit au plus quatre images
  à juger, avec leurs planches et la scène voisine, réduites à 1024 px. Le format 9:16 se mesure sans IA. L’avis est lié à
  l’adresse du fichier : une autre prise n’en a pas. Essayé sur l’épisode 1 de Tino avec Claude Opus, effort bas (décembre 2026) :
  il retrouve la scène 1 au mauvais format et la première planche ratée, garde les autres images, mais hésite d’un essai à l’autre
  sur une planche limite. D’où `essais_precedents` et le rappel affiché sur une image déjà refaite.
  L’âge compte aussi (28 décembre 2026) : une correction « front lisse » avait donné 40 ans à une vieille dame de 75 ans, et l’ancienne
  consigne gardait cette planche (deux essais sur deux). La nouvelle la refait et redemande des rides douces, quatre sur quatre, sans
  déjuger les autres planches de « La Consigne » ni du « Garage de Tino » (Claude Opus, effort bas). Ne pas retirer « rides creusées » de la
  liste des défauts : sans ces mots, un visage momifié passait trois fois sur trois.
  Trois miniatures à choisir partent dans la même demande avec `a_departager`, et la réponse doit nommer `preferee` (28 décembre 2026). Le conseil
  est gardé sous `avis.departage`, lié aux adresses des trois fichiers. Vérifié avec des réponses simulées, jamais encore sur de vraies affiches.
- **Prompt des moteurs payants**, commun à Happy Wan, Magi 2 et Seedance : `src/public/prompt-magi.txt` est la seule consigne. Claude ou ChatGPT, selon le réglage de rédaction,
  écrit le prompt d’après les images de la scène. `src/lib/magi.ts` contrôle la réponse (rubriques, répliques et voix mot pour mot,
  durée, images citées). Une rubrique renommée se change des deux côtés. La scène qui ouvre le film parle dès son premier plan :
  sans règle dédiée, l’IA pose d’abord le cadre large de @Image1 en silence (1,5 s sur Tino). Avec elle, la voix part à 0,2 s,
  mais la réplique se partage souvent entre deux plans et un guillemet peut manquer : la consigne demande de les fermer
  dans chaque plan (cinq essais acceptés sur cinq, Claude Opus, 28 décembre 2026). Les repères `@Image1`… suivent l’ordre d’envoi
  des fichiers. Ils viennent de ComfyUI et d’autres intégrations, la doc du modèle chez Higgsfield ne les décrit pas.
  Vérifié le 23 décembre 2026, un prompt écrit d’après l’image de raccord reste à jour quand la vidéo arrive : un lot écrit et fait
  payer tous ses prompts avant la première vidéo, et le périmer en route l’arrête à la scène 2. Écrit d’après une vidéo,
  il est périmé dès qu’elle est remplacée. L’empreinte prend l’adresse du média, car une relance échouée efface `at`.
  Le débit se contrôle aussi (27 décembre 2026) : sans consigne, 8 des 9 prompts du « Garage de Tino » pressaient une réplique au-delà
  du débit choisi, jusqu’à 4 mots par seconde. `secondes_par_replique` donne le temps voulu (`tempsParole`, mêmes plafonds que le
  metaprompt) et `lirePrompt` refuse un plan parlé trop court, à 10 % près. Les guides tiers conseillent 2 à 3 mots par seconde, en anglais.
  Aucune prise payante n’a encore mesuré l’effet.
  Vérifié le 27 décembre 2026 sur une vraie prise Happy Wan, « répares » a été dit « repères » malgré « clearly articulated ».
  La consigne demande donc d’écrire le son des mots à risque dans l’indication de jeu, hors guillemets : entre guillemets,
  `lirePrompt` y verrait une réplique changée. L’effet sur une nouvelle prise payante n’est pas encore mesuré.
- **Source TikTok** (vérifié le 16 décembre 2026) : la liaison locale lit la page, les sous-titres et la vidéo
  (`scripts/acp/tiktok.mjs`), sans ouvrir d’onglet ni injecter de script dans la page. Le serveur vidéo exige
  les témoins posés par la page (`tt_chain_token`) et le `referer` TikTok. Ce module est compilé avec l’hôte.
- **Compte TikTok du créateur** (doc lue et connexion réussie avec un vrai compte sans vidéo le 28 décembre 2026) : `desktop/src/compte-tiktok.ts`, sans rapport avec la source.
  Le Login Kit exige un secret que ClipClap ne peut pas livrer : chacun crée sa clé en mode Sandbox (sans validation, 10 comptes au plus).
  Le portail refuse un nom d’app déjà pris (« ClipClap » l’est) et exige des adresses de conditions et de confidentialité, sans les contrôler en Sandbox.
  `code_challenge` est le SHA-256 en **hexadécimal**, pas en base64url comme la norme. L’adresse enregistrée est `http://127.0.0.1:*/callback/`, barre finale comprise.
  Constaté le 28 décembre 2026 sur le vrai serveur : `/v2/oauth/` refuse `;charset=UTF-8`, que `fetch` ajoute seul à un `URLSearchParams`
  (`invalid_request`, « parameters are malformed »). Écrire l’en-tête soi-même. Ses refus arrivent en HTTP 200, ceux de `/v2/user/` et `/v2/video/` en 401.
  Le jeton dure 2 h. Celui de renouvellement dure 180 jours et change à chaque usage : l’enregistrer avant tout autre appel, une opération à la fois.
  L’API ne donne que des totaux publics : ni durée moyenne de lecture, ni abonnés par vidéo. Les vues sur 30 jours se déduisent d’un relevé par jour
  gardé 35 jours (`bilan`). Aucun droit (« scope ») du portail ne donne la rétention, liste relue le 28 décembre 2026. L’API qui la donne (TikTok API for Business, « Accounts »)
  exige une société, et un compte TikTok Entreprise n’entre pas dans le Programme de récompenses : ne propose ni l’un ni l’autre. Hors paquet, `STUDIO_TIKTOK` désigne un faux serveur. Aucun test ne doit joindre TikTok.
- **Analyse des vidéos du compte** : `analyseTikTok.ts` compare chaque vidéo à la médiane des autres, les vues au même âge (relevés à deux jours d’écart au plus), les réactions pour 1 000 vues.
  Sous les minimums, elle dit ce qui manque plutôt que de juger. `liensTikTok.ts` reconnaît le film derrière une vidéo ; seules les réponses du créateur s’enregistrent (`videosTikTok`, hors sauvegarde).
  `retoursTikTok.ts` ajoute à la demande d’un épisode les résultats des trois derniers de sa série. L’IA ne reçoit que des mesures et nos phrases, jamais un texte lu sur TikTok, et rien d’un film à confirmer.

Dans `scripts/acp/gardes.mjs`, conserver la distinction entre compte incertain,
dépassement payant possible et quota inclus indisponible. Un contrôle incomplet ne permet
pas d’envoyer la consigne. Pour Codex, conserver le mode `read-only` de la session.

## Installation et fermeture

- L'app télécharge les outils au premier lancement et les extrait avec le tar du système dans
  `userData/outils/<empreinte>`. Chaque port lance le binaire AOT de la coquille avec `studio://app/`.
  Son dossier de travail `userData/liaison/<version>-<empreinte>` contient `installation.json`.
  La récupération lit le dossier voisin `recuperation`. Réserver stdout aux trames, y compris sous Bun.
  Pour Codex, relancer le même binaire avec `--adaptateur` dans le dossier temporaire de session.
- Vérifié le 28 décembre 2026 hors ligne. Après une coupure, `Generations.retrouver` peut faire passer la tentative
  ACP de `verification` à `reussite` sans enregistrer le média dans le film. Même un PNG tronqué après son en-tête
  a passé cette vérification. Pour rattacher le fichier, garder `collect` avec l’identifiant d’origine, le décodage
  de `validateMedia` et la transaction de `storeMedia`. Ne jamais rejouer la commande de génération.
- Vérifié le 16 décembre 2026, préparer la configuration une seule fois par lancement. Recréer ce dossier entre
  deux demandes rapprochées supprime le répertoire de travail de l’hôte précédent, encore utilisé sous Windows.
  Pour servir un profil temporaire Windows, comparer la racine obtenue par `realpathSync.native` aux fichiers
  résolus par `fs.promises.realpath` afin de traiter pareillement les alias courts du dossier temporaire.
- Fermer un port ferme l'entrée de l'hôte, puis arrête son groupe de processus (Mac) ou son arbre (`taskkill /t`).
- « Connecter » écrit `connexion-<agent>.command` (Mac) ou `.cmd` (Windows) et l'ouvre avec `shell.openPath` :
  la page ne choisit que le service. Dans un `.cmd`, `%` se double même entre guillemets.
- Hors paquet : `STUDIO_OUTILS` (dossier assemblé, rien n'est téléchargé) et `STUDIO_LIAISON` (chemin du binaire de test).
  `STUDIO_OUTILS_REELS=<dossier> node --test test/electron/liaison.mjs` lance le vrai hôte avec le vrai Codex.

Lors de la fermeture de l’application, suivre aussi les [règles Electron](chromium.md).
Pour changer le lot d’outils ou ses dépendances, lire [Distribution](distribution.md).

## Récupération et essais réels

- Après une rupture, chercher d’abord la copie locale de la tentative du film concerné.
  Une demande à récupérer ne doit jamais provoquer un nouvel envoi automatique.
  Conserver le résultat si le dernier appel a épuisé le quota.
  Voir les scénarios de `test/electron/liaison.mjs`.
- Pour un essai demandé sur les sites IA, utiliser un film et des conversations dédiés. En cas d’échec,
  vérifier le dernier tour et les pièces jointes avant toute relance. Rejouer localement le HTML reçu
  ou récupérer les médias déjà générés quand ils suffisent. Ne versionner que des reproductions réduites
  et anonymisées. Distinguer dans la PR le ZIP essayé, les reprises manuelles et les étapes rejouées sur le correctif.
- Vérifié le 20 décembre 2026 avec Grok Build 1.0.112, « Aucun MP4 reçu » a aussi été affiché pour des
  vidéos déjà écrites dans le dossier de la session. `updates.jsonl` confirme l’appel et le tour côté Grok,
  sans consigner la réponse JSON-RPC exacte reçue par le Studio. Si le MP4 de la tentative est présent,
  l’importer dans la scène avant d’envisager une nouvelle génération.
- Vérifié le 20 décembre 2026 avec Grok Build 1.0.112, Grok a consigné `failed` après un refus en mode automatique
  et `completed` après une génération réussie. La liaison n’a confirmé l’autorisation dans aucun des deux cas.
  Sans `allow-once` confirmé, conserver le refus de lecture du média. Après `completed` et `end_turn`, seule
  la présence d’un fichier régulier canonique permet de conseiller l’import manuel.

- Vérifié le 27 décembre 2026 : pour les brouillons, exiger un seul `extra_usage` Claude indisponible
  (un doublon peut donner deux états contradictoires). L’empreinte du prompt inclut les plans précédents
  transmis, même quand les références visuelles n’ont pas changé.
