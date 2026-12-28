---
name: studio-ecran
description: Ajouter ou modifier un écran, un composant, un dialogue ou un texte de l'interface de ClipClap (Svelte 5, Tailwind v4, thème « banc de montage »). À utiliser dès qu'un fichier de src/components/ ou src/styles/theme.css change, ou qu'un libellé visible par l'utilisateur est écrit.
---

# Écran ou composant du studio

## Avant d'écrire

1. Lis `DESIGN.md` (sections 2 Couleurs, 4 Composants, 5 Mise en page, 8 Texte, 9 À faire, à éviter) et la fiche de l’écran dans `docs/design/ecrans/`. Ouvre la page Kit UI
   (`/kit.html` avec `bun run preview`) et l'écran voisin le plus proche
   dans `src/components/` : on prolonge l'existant, on n'invente pas un style.
2. Repère l'état concerné dans `src/lib/` (`production`, `draft`, `settings`, `feedback`) : le composant lit cet état
   et appelle ses méthodes, il ne recopie pas la logique.

## En écrivant

- Svelte 5 en runes : suis les [règles Svelte](../../rules/svelte.md).
- Primitives de `src/components/ui/` (`Button`, `FileButton`, `Switch`, `StatusBadge`, `Notice` pour tout encart d'état), classes de `src/components/ui.ts`
  (`field`, `card`, `label`, `hint`, `segment`) et jetons du
  thème (`bg-raised`, `text-fg-muted`, `bg-danger-soft`…). Aucune couleur en dur, aucune ombre sur une carte.
- Un seul `<Button variant="primary">` visible : si l'écran en a déjà un, la nouvelle action est `secondary` ou `ghost`.
  Jamais de `<button>` stylé à la main pour une action : `Button`, et du placement seulement dans son `class`.
- Grilles fixes pour l’app agrandie ; pas de `sm:` / `md:` / `lg:`.
- Rien ne s’insère au-dessus d’un contenu cliquable sans geste du créateur : un message qui arrive seul (fichier reçu, échec,
  alerte) a sa place gardée, comme `rappel` de `StepHead`, ou s’affiche en dessous. Sinon la cible descend sous la souris.
  Un volet ouvert par un clic peut pousser la suite.
- États : mot ou symbole + couleur (✓ … ✕ ! ○), jamais la couleur seule. Bouton désactivé : dis pourquoi.
- Texte en français, tutoiement, verbe de l'action ; erreur = ce qui s'est passé + quoi faire.
- Avancement et confirmations dans une région `aria-live="polite"` ; zone qui défile : `tabindex="0"` + `aria-label`.
- Texte venu de l'extérieur affiché comme texte ; `{@html}` uniquement avec `renderMd()`.
- Logique non triviale (formatage, calcul d'état, libellé) : fonction pure dans `src/lib/`, testée dans `test/`.

## Si l’opération prend du temps

- Reprends le bloc d’avancement de `DESIGN.md` (`WritingProgress` ou `MediaProgress`).
  Affiche la dernière étape observée et la scène concernée. Si le total est inconnu, reste
  sur le nombre déjà traité. Annonce les changements d’étape, garde le chrono hors des annonces.
- Quand l’arrêt est possible, garde la commande accessible pendant l’attente. Après interruption,
  indique ce qui a été conservé et propose la reprise appropriée. Pour un média en attente,
  sépare la récupération d’un nouvel envoi et annonce le coût avant confirmation.
- Exerce la transition en cours → interruption → reprise dans le test concerné. Vérifie que le
  résultat partiel reste disponible et qu’une récupération ne déclenche aucune génération.

## Après

1. Pendant les retouches, cible les tests du composant ou de sa logique. Pour un parcours, suis
   `studio-verifier-interface`. Réserve la suite complète à la vérification avant envoi de `studio-livrer-version`.
2. Vérifie l'écran dans l’app agrandie (taille de `bun run ecran`) avec `studio-verifier-interface`. Capture chaque état touché
   (vide, rempli, erreur, en cours si possible). Regarde la capture, ne te contente pas du DOM.
3. Si un motif nouveau apparaît (composant, état, couleur), ajoute-le à la fiche de l’écran (ou à `DESIGN.md` pour un motif partagé) et à la page Kit UI
   (rubrique dans `src/components/kit/`) dans la même PR.
4. Un écran qui montre une image ou une vidéo du film peut réutiliser `PhonePreview.svelte` (DESIGN.md, section 11).
