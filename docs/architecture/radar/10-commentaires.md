# R10 · Estimer la demande de suite avec un échantillon explicite

**Contexte.** Un compteur de commentaires peut traduire une controverse. Les premiers messages affichés peuvent
être triés par popularité. Le nombre de commentaires ne donne pas le nombre de spectateurs qui veulent la suite.

**Décision.** Activer uniquement si R02 valide lecture et traitement. Sur une vidéo choisie, borner à 200 commentaires
de premier niveau, relever heure, ordre fourni et nombre accessible. Dédupliquer les copies exactes normalisées
et exclure réponses du créateur identifiables, messages vides et contenus hors périmètre. Conserver les volumes écartés.
Traiter localement le texte en mémoire, sans pseudonymes persistés, citations, envoi à une IA distante ou profilage.

Classer les demandes explicites de suite, souhaits de retour d’un personnage, théories, critiques, autres et incertains.
Une demande peut aussi être une théorie, mais compte une seule fois au numérateur. Distinguer « parte 2 por favor »
de « je viens de la partie 2 », « não quero continuação » et « no more parts ». Les ambiguïtés restent au dénominateur.
Stocker uniquement les agrégats, la langue, la version de règle et les conditions du prélèvement.

**Restitution.** Sur 200 reçus, 20 écartés et 45 demandes, afficher « 45 sur 180 commentaires analysés (25 %) ».
Sous 50 retenus, montrer seulement les effectifs. Signaler un ordre inconnu ou par popularité. Comparer seulement
à méthode, âge et langue identiques. Ne pas généraliser aux spectateurs ni extrapoler aux messages non lus.

**Preuve et repli.** Sur 50 exemples annotés par langue incluant ironie, négations et doublons, mesurer précision
et rappel séparément. Viser 90 % de précision pour les demandes sur dix prédictions au minimum par langue.
Sinon masquer l’indicateur de cette langue. Aucun effet sur R05 ou R08, y compris si l’accès disparaît.
