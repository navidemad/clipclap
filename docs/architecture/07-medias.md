# 07 · Découpler la transcription et mesurer les traitements locaux

**Contexte.** Whisper fonctionne en WebAssembly dans un worker de la page. Un essai WebGPU a produit
du texte incohérent sans erreur technique. Une mesure de vitesse seule ne justifie pas un changement de moteur.

**Décision.** Le moteur de production possède les tâches, la progression, les résultats et l’annulation.
Pour la référence WASM, héberger le worker dans un contexte Chromium dédié à la transcription,
indépendant de la fenêtre principale et sans accès aux commandes privilégiées.
Comparer cette solution à Whisper natif sur les mêmes extraits français et les mêmes modèles lorsque disponibles.
Pour les images clés et les raccords, comparer FFmpeg à l’extraction existante sur les mêmes instants vidéo.

**Sortie.** Mesurer durée, pic mémoire, erreurs de transcription et décalage temporel sur un corpus versionné
ou reproductible. Publier les mesures par système et les écarts de qualité. Vérifier le premier téléchargement,
la reprise hors ligne depuis le cache, la fermeture de fenêtre, l’annulation et la conservation du dernier texte valide.
Tester une vidéo longue sans charger son contenu intégral dans l’interface.

**Repli.** Conserver WASM et l’extracteur validé si le gain mesuré ne compense pas une régression.
La décision justifiée de garder un moteur existant clôt la comparaison.
