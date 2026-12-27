# Socle de mise en page

Base commune pour une application de bureau dense : espacements, texte, largeurs, états, focus et accessibilité.
Elle ne contient ni marque, ni couleur, ni police, ni dépendance. Les valeurs sont dans [socle.css](socle.css), une feuille CSS seule.

En cas de désaccord entre les sources : les contraintes du projet, puis WCAG 2.2 AA, puis Apple, puis les autres.
Pages lues le 27 décembre 2026.

## Espacements

Une échelle, base 4 : **4, 8, 12, 16, 20, 24, 32, 40, 48 px**. Aucune autre valeur. 2 px sert seulement à caler une icône sur son texte.

| Rôle | Variable | Valeur | Usage |
|---|---|---|---|
| Dans un contrôle | `--espace-controle` | 8 px | icône et texte, boutons voisins, filtres |
| Dans une carte | `--espace-bloc` | 12 px | titre, texte, commandes d’un même sujet |
| Entre cartes | `--espace-cartes` | 20 px | cartes, colonnes, marge intérieure d’une carte |
| Entre sections | `--espace-sections` | 24 px | sections sans cadre, marge d’un dialogue |
| Marge de page | `--espace-page` | 20 px | bords gauche et droit |

- Plus deux éléments sont liés, plus ils sont proches. Un écart plus grand doit annoncer un autre sujet.
- Nomme la relation (`--espace-cartes`), pas la valeur : changer la densité se fait alors à un seul endroit.
- 4 px sépare un libellé de son champ ou deux lignes d’un même texte. 32 à 48 px entourent un état vide.
- Pour hésiter entre deux pas, prends le plus petit dans un écran de travail, le plus grand dans un écran de lecture.

Sources : [Carbon](https://carbondesignsystem.com/elements/spacing/overview/) (petits pas dans un composant, grands pas pour la densité d’ensemble),
[Atlassian](https://atlassian.design/foundations/spacing) (petit, moyen ou grand écart selon la relation),
[Fluent 2](https://fluent2.microsoft.design/layout) (base 4, petites valeurs réservées aux icônes),
[jetons Fluent 2](https://fluent2.microsoft.design/design-tokens) (une valeur brute, puis un nom qui dit la fonction).

## Texte

| Usage | Variable | Taille |
|---|---|---|
| Aide, libellé, étiquette | `--t-aide` | 13 px |
| Corps | `--t-corps` | 15 px |
| Titre de section | `--t-section` | 18 px |
| Titre d’écran | `--t-ecran` | 24 px |
| Grand titre, affiche | `--t-titre`, `--t-affiche` | 32, 44 px |

- Interligne de 1,5. Un paragraphe s’arrête à 70 caractères, un écran non.
- La hiérarchie vient de la taille, de la graisse et du contraste, avec peu de polices. Pas de graisse fine en petit.
- Les nombres qui changent gardent des chiffres de même largeur (`.chiffres`).

Source : [Apple, typographie](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/typography.json) (macOS : 13 pt par défaut, 10 pt au minimum).

## Largeurs

| Variable | Valeur | Usage |
|---|---|---|
| `--colonne-vignette` | 72 px | vignette à gauche de son texte |
| `--panneau-fixe` | 240 px | menu, aperçu d’appoint |
| `--panneau-etroit` | 300 à 420 px | liste, lecture |
| `--panneau-large` | 336 à 520 px | inspecteur, réglages |

- Le panneau garde sa largeur, le contenu prend le reste (`.avec-panneau`, `.avec-menu`). Trois colonnes au plus.
- Pas de grille à 12 colonnes : elle sert des pages d’édition, pas un outil où un inspecteur accompagne un contenu.
- Le plus important va en haut et au début de la ligne. Aucune action essentielle seulement en bas de la fenêtre.

Sources : [Carbon, grille](https://carbondesignsystem.com/elements/2x-grid/overview/) et [Ant Design](https://ant.design/docs/spec/layout) (panneau fixe, zone de travail souple),
[Material 3](https://m3.material.io/foundations/layout/breakpoints/large-extra-large) (deux panneaux conseillés, trois au plus, marges de 24),
[Apple, mise en page](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/layout.json) (ordre d’importance, bas de fenêtre).

## Contrôles et états

- Champ, bouton et sélecteur d’une même rangée ont la même hauteur : 40 px, ou 32 px partout dans une zone dense.
- Une seule action principale visible par écran.
- Un état se dit avec un mot ou un symbole, puis avec une couleur : à faire, en cours, prêt, à vérifier, échec, indisponible.
- Un contrôle indisponible dit pourquoi. Une erreur dit ce qui s’est passé et quoi faire.
- Une opération longue montre sa dernière étape connue et propose l’arrêt quand il est possible.

## Accessibilité

| Règle | Seuil | Source |
|---|---|---|
| Texte sur son fond | 4,5:1, ou 3:1 à partir de 24 px (18,66 px en gras) | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| Bord d’un champ, icône utile, focus | 3:1 avec ce qui les touche | [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| Cible cliquable | 24 × 24 px au minimum, ou assez d’espace autour. Vaut aussi pour un titre de volet et un lien seul sur sa ligne | [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| Élément au focus | jamais entièrement caché par un bloc collant | [WCAG 2.4.11](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) |
| Couleur, mouvement, clavier | jamais la couleur seule, fondus en mouvement réduit, tout au clavier | [Apple, accessibilité](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json) |

- Le focus se voit toujours : trait de 3 px, décalé de 2 px (`:focus-visible`).
- Un en-tête ou un pied collant publie sa hauteur (`--collant-haut`, `--collant-bas`) pour que le défilement s’arrête avant lui.
- Une zone qui défile a un nom et reçoit le focus. Un changement annoncé vit dans une région `aria-live` présente avant le message.
- Un lien « Aller au contenu » ouvre la page (`.evitement`).

## Adapter à un nouveau projet

1. Copie `socle.css` et importe-la avant les styles du projet.
2. Définis les couleurs `--c-…` dans la feuille du projet. Vérifie chaque paire avec les seuils ci-dessus, par un test si possible.
3. Choisis une police pour l’interface. Garde les tailles, sauf raison écrite.
4. Règle la densité par les cinq rôles, jamais écran par écran. Pour un projet plus aéré, passe `--espace-bloc` à `--e-16` et `--espace-cartes` à `--e-24`.
5. Garde les largeurs de panneau utiles et retire les autres. Pour le web mobile ou la tablette, ajoute les points de rupture : ce socle ne couvre que l’ordinateur.
6. Avec un outil de classes utilitaires, branche ses jetons sur ces variables au lieu de recopier les valeurs.
7. Ajoute un test qui refuse une valeur hors échelle et une largeur sans nom. Pour un projet existant, compte les écarts par fichier et interdis que ce nombre monte.
8. Monte une page qui montre l’échelle, les rôles, les largeurs, les contrôles et tous les états. Regarde-la à la taille réelle avant le premier écran.
