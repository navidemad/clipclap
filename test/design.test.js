/* Les règles de DESIGN.md qui se vérifient en lisant le code des composants. Le studio n'a qu'un thème
   et ne vise que l'ordinateur : une couleur en dur échappe au test de contraste (theme.test.js) et ne
   suit plus un changement de jeton ; un point de rupture mobile empile un écran pensé pour 1180 px. */
import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { read } from './load.js';
import { motifsKit } from './motifs-kit.mjs';

const DIR = 'src/components';
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.(svelte|ts)$/.test(e.name) ? [`${dir}/${e.name}`] : [],
  );
// Les écrans et leurs blocs (produce/, create/). Les primitives de ui/ ont leurs propres lois plus bas.
const files = walk(DIR)
  .map((p) => p.slice(DIR.length + 1))
  .filter((name) => !name.startsWith('ui/'))
  .map((name) => ({ name, lines: read(`${DIR}/${name}`).split('\n') }));
/** Lignes de tous les composants qui correspondent, sous la forme « Fichier:ligne  texte » */
const hits = (re, keep = () => true) =>
  files.flatMap(({ name, lines }) =>
    lines.flatMap((l, i) => (keep(name, l) && [...l.matchAll(re)].length ? [`${name}:${i + 1}  ${l.match(re)[0]}`] : [])),
  );

// DESIGN.md, section 11 : l'aperçu du téléphone imite l'application (blanc sur la vidéo, tailles
// proportionnelles au cadre). C'est la seule exception.
const PHONE = 'PhonePreview.svelte';
const outsidePhone = (name) => name !== PHONE;

// Les primitives, les états et les points d'entrée portent aussi des classes : un `text-red-400` et des
// `bg-white/5` y sont restés longtemps parce que les lois ne lisaient que le premier niveau de src/components.
const styled = ['src/components', 'src/lib', 'src/entrypoints']
  .flatMap(walk)
  .filter((p) => !p.endsWith(`/${PHONE}`))
  .map((path) => ({ path, text: read(path) }));
/** Occurrences dans tout ce qui porte des classes, sous la forme « chemin  texte » */
const everywhere = (re, keep = () => true) => [
  ...new Set(styled.flatMap(({ path, text }) => [...text.matchAll(re)].filter((m) => keep(m, path)).map((m) => `${path}  ${m[0]}`))),
];

describe('système de design : les lois valent partout, primitives comprises', () => {
  const COLOR =
    /(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|accent|caret|divide|shadow)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?:\/\d+)?/g;
  test('aucune couleur Tailwind fixe ni hex dans une primitive, un état ou un point d’entrée', () => {
    expect(everywhere(COLOR, (m) => !/^backdrop:bg-black\/\d+$/.test(m[0]))).toEqual([]);
    expect(
      everywhere(
        /#[0-9a-fA-F]{6}\b|\b(?:rgba?|hsla?|oklch)\(/g,
        (_, path) => path.startsWith('src/components/ui/') || path === 'src/lib/states.ts',
      ),
    ).toEqual([]);
  });
  test('un rayon vient de l’échelle du thème, jamais d’une valeur écrite sur place', () => {
    // Un coin de 26 px ici, de 4 px là : l'interface cesse de paraître d'une seule main
    const RADIUS = /(?<![\w-])(?:[\w-]+:)*rounded(?:-(?:[trblse]{1,2}))?(?:-([\w.[\]]+))?(?![\w-])/g;
    const scale = ['xs', 'sm', 'md', 'lg', 'card', 'control', '2xl', 'full', 'none'];
    expect(everywhere(RADIUS, (m) => m[1] !== undefined && !scale.includes(m[1]))).toEqual([]);
  });
  test('une valeur entre crochets ne sert qu’à la mise en page', () => {
    // Largeurs, hauteurs et grilles dépendent de l'écran ; couleur, texte, rayon, ombre et espacement viennent du thème
    const ARBITRARY = /(?<![\w-])(?:[\w-]+:)*([a-z][a-z-]*?)-\[[^\]]+\]/g;
    const layout =
      /^(?:w|h|size|min-w|max-w|min-h|max-h|grid-cols|grid-rows|col-span|aspect|object|inset|top|left|right|bottom|basis|translate-[xy]|min|max|group-has|has|z)$/;
    expect(everywhere(ARBITRARY, (m) => !layout.test(m[1]))).toEqual([]);
  });
  test('un écran ne passe à une primitive que du placement', () => {
    // Button accepte `class` pour se ranger dans une grille ; y glisser une couleur ou une hauteur recréerait un second bouton
    const placement =
      /^(?:m[lrxytb]?-auto|shrink-0|grow|flex-1|min-w-0|w-full|(?:justify-|place-)?self-[a-z]+|(?:col|row)-(?:span|start|end)-\d+|order-\d+)$/;
    const passed = styled.flatMap(({ path, text }) =>
      [...text.matchAll(/<(Button|FileButton|Switch|StatusBadge)\b[^>]*?\sclass="([^"]*)"/g)].flatMap((m) =>
        m[2]
          .split(/\s+/)
          .filter((c) => c && !placement.test(c))
          .map((c) => `${path}  <${m[1]}> ${c}`),
      ),
    );
    expect(passed).toEqual([]);
    expect(everywhere(/<(?:Button|FileButton|Switch|StatusBadge)\b[^>]*?\sclass=\{/g)).toEqual([]);
  });
  test('une action est un Button : aucun contrôle recomposé à la main hors de ui/', () => {
    // Deux boutons ont coexisté (40 px et 44 px, deux fonds) : chaque écran choisissait le sien
    expect(read('src/components/ui.ts')).not.toMatch(/export const btn/);
    const handmade = styled
      .filter(({ path }) => !path.startsWith('src/components/ui/'))
      .flatMap(({ path, text }) =>
        [...text.matchAll(/<(button|label|summary|a)\b[^>]*?\sclass="([^"]*)"/g)]
          // Un choix à cocher (aria-pressed) est un état, pas une action
          .filter(
            (m) =>
              !/aria-(?:pressed|checked)/.test(
                text
                  .slice(m.index, m.index + 600)
                  .split('\n\n')[0]
                  .split(/>\s*\n/)[0],
              ),
          )
          .filter(
            (m) =>
              /(?<![\w-])bg-drama(?![\w-])/.test(m[2]) ||
              (/(?<![\w-])(?:min-h-(?:9|10|11)|h-(?:9|10|11))(?![\w-])/.test(m[2]) &&
                /(?<![\w-])border-border-(?:strong|subtle)(?![\w-])/.test(m[2]) &&
                /(?<![\w-])px-\d/.test(m[2])),
          )
          .map((m) => `${path}  <${m[1]}> ${m[2].slice(0, 70)}`),
      );
    expect(handmade).toEqual([]);
  });
});

describe('espacements et largeurs (DESIGN.md, section 5)', () => {
  // Quarante écrans avaient chacun leurs 6, 10 ou 14 px et huit largeurs de colonne : deux blocs jumeaux ne tombaient
  // jamais au même endroit. L’échelle (4, 8, 12, 16, 20, 24, 32, 40, 48) et les largeurs nommées décident à leur place.
  const ECHELLE = ['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', 'auto', 'full'];
  const ROLES = ['controle', 'bloc', 'cartes', 'sections', 'page'];
  const ESPACE =
    /(?<![\w-])(?:[\w[\]&>*:.-]+:)*-?(?:gap(?:-[xy])?|space-[xy]|p[xytblrse]?|m[xytblrse]?|scroll-[mp][xytblrse]?|inset(?:-[xy])?|top|right|bottom|left)-(\[[^\]]+\]|\(--[\w-]+\)|[a-z][a-z-]*|[\d./]+)(?![\w-])/g;
  // Une position en proportion ou calée sur un bloc mesuré n’est pas un espacement
  const position = (classe, valeur) =>
    /^(?:[\w-]+:)*-?(?:inset|top|right|bottom|left)-/.test(classe) &&
    (/^\[-?[\d.]+%\]$/.test(valeur) || /^(?:\d\/\d|\(--file\)|sous-bandeau)$/.test(valeur));
  // 2 px : seulement pour descendre une icône sur la première ligne de son texte, ou la serrer contre lui dans une étiquette étroite
  const optique = (classe, path, avant) =>
    (classe === 'mt-0.5' && /<[A-Z]\w*\s[^<]*$/.test(avant)) || (classe === 'gap-0.5' && path === 'src/components/ui/StatusBadge.svelte');
  const horsEchelle = ({ path, text }) =>
    [...text.matchAll(ESPACE)].filter(
      (m) =>
        !ECHELLE.includes(m[1]) &&
        !ROLES.includes(m[1]) &&
        !position(m[0], m[1]) &&
        !optique(m[0], path, text.slice(Math.max(0, m.index - 300), m.index)),
    );
  // Une colonne à largeur propre porte un nom. Restent libres : `auto`, les parts (`fr`) et les grilles de vignettes (`auto-fill`).
  const sansNom = ({ text }) =>
    [...text.matchAll(/(?<![\w-])grid-cols-\[([^\]]+)\]/g)].filter((m) =>
      /\d(?:px|rem|%|vw)|clamp\(/.test(m[1].replace(/repeat\(auto-(?:fill|fit),.*\)$/, '')),
    );
  const ecarts = Object.fromEntries(
    styled
      .map((f) => [f.path.replace('src/components/', ''), [...horsEchelle(f), ...sansNom(f)].map((m) => m[0])])
      .filter(([, l]) => l.length),
  );

  // Écrans pas encore migrés, avec leur nombre d’écarts. Cette liste ne fait que raccourcir : un écran corrigé en sort,
  // un écart de plus fait échouer le test. N’y ajoute rien.
  const A_MIGRER = {};
  test('un espacement vient de l’échelle ou d’un rôle, une largeur de panneau porte un nom', () => {
    const nouveaux = Object.entries(ecarts).filter(([name]) => !(name in A_MIGRER));
    expect(nouveaux).toEqual([]);
    expect(Object.fromEntries(Object.entries(ecarts).map(([name, l]) => [name, l.length]))).toEqual(A_MIGRER);
  });
  test('le contrôle voit bien un écart : une valeur de 6 px, une marge entre crochets, une colonne chiffrée', () => {
    // Une expression trop étroite laisserait tout passer en silence
    const vus = (text) => [...horsEchelle({ path: 'essai', text }), ...sansNom({ text })].map((m) => m[0]);
    expect(vus('<p class="gap-1.5 pb-[7px] hover:-mt-px grid-cols-[minmax(0,1fr)_clamp(300px,24vw,420px)]">')).toHaveLength(4);
    expect(vus('<p class="mt-0.5">')).toHaveLength(1);
    expect(
      vus('<Icone size={14} class="mt-0.5" /><p class="gap-2 p-cartes top-[15%] grid-cols-[minmax(0,1fr)_var(--panneau-large)]">'),
    ).toEqual([]);
  });
  test('chaque rôle et chaque largeur nommée est décrit dans DESIGN.md et montré au Kit', () => {
    const css = read('src/styles/theme.css');
    const section = read('DESIGN.md')
      .split(/^## /m)
      .find((s) => s.startsWith('5. Mise en page'));
    const kit = read(`${DIR}/kit/Theme.svelte`);
    const roles = [...css.matchAll(/--spacing-([\w-]+): \d+px/g)].map((m) => m[1]);
    expect(roles).toEqual(ROLES);
    const largeurs = [...css.matchAll(/--((?:panneau|colonne)-[\w-]+):/g)].map((m) => m[1]);
    expect(largeurs.length).toBeGreaterThan(2);
    for (const nom of [...roles, ...largeurs]) {
      expect(section, nom).toContain(`| \`${nom}\` |`);
      expect(kit, nom).toContain(`'${nom}'`);
    }
  });
});

describe('socle réutilisable (docs/design)', () => {
  // Le socle part dans d’autres projets : une marque, une couleur ou un outil resté dedans se recopierait avec lui.
  // Il reste aussi la copie exacte des valeurs du thème, sinon les deux documents se contrediraient en silence.
  const css = read('docs/design/socle.css');
  const md = read('docs/design/socle.md');
  const theme = read('src/styles/theme.css');
  test('ni marque, ni couleur fixe, ni dépendance à un outil', () => {
    expect(`${css}${md}`).not.toMatch(/clipclap|tiktok|tailwind|svelte|electron|unbounded|onest/i);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(|@import|@apply|@theme/i);
  });
  test('mêmes rôles et mêmes largeurs que le thème', () => {
    const pas = Object.fromEntries([...css.matchAll(/--e-(\d+): ([\d.]+)rem/g)].map((m) => [m[1], Number(m[2]) * 16]));
    for (const [px, valeur] of Object.entries(pas)) expect(valeur, px).toBe(Number(px));
    const socle = Object.fromEntries([...css.matchAll(/--espace-([\w-]+): var\(--e-(\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
    expect(socle).toEqual(Object.fromEntries([...theme.matchAll(/--spacing-([\w-]+): (\d+)px/g)].map((m) => [m[1], Number(m[2])])));
    const enPixels = (texte) => texte.replace(/([\d.]+)rem/g, (_, n) => `${Number(n) * 16}px`);
    const largeurs = (texte) =>
      Object.fromEntries([...texte.matchAll(/--((?:panneau|colonne)-[\w-]+): ([^;]+);/g)].map((m) => [m[1], enPixels(m[2])]));
    expect(largeurs(css)).toEqual(largeurs(theme));
  });
});

describe('« en cours » a une seule couleur (DESIGN.md, section 2)', () => {
  test('les blocs d’avancement sont bleus comme l’étiquette « en cours », jamais ambre', async () => {
    // L'étiquette d'une tâche en cours était bleue et le bloc d'avancement ambre : la même information en deux
    // couleurs, et l'ambre ne distinguait plus ce qui demande un regard (« À vérifier », « À récupérer »).
    const { STATES } = await import('../src/lib/states');
    expect(STATES.run.cls).toMatch(/text-info/);
    for (const name of ['MediaProgress.svelte', 'WritingProgress.svelte']) {
      const text = read(`${DIR}/${name}`);
      expect(text, name).toMatch(/<Notice tone="info"/);
      expect(text, name).not.toMatch(/warning/);
    }
    expect(read(`${DIR}/ui/Notice.svelte`)).toMatch(/info: \{ box: 'bg-info-soft', title: 'text-info'/);
    // Les statuts écrits à côté d'un bouton « Arrêter » suivent la même règle
    expect(
      hits(/[^\n]*role="status"[^\n]*text-warning[^\n]*(?:writingStatus|draft\.status)|Montage · \{rendu\.progression\}[^\n]*/g, (_, l) =>
        /warning/.test(l),
      ),
    ).toEqual([]);
  });
});

describe('un sens, une primitive (DESIGN.md, section 4)', () => {
  test('un encart d’état passe par Notice : hors de ui/, un fond d’état ne sert qu’à une pastille', () => {
    // Quatorze encarts recomposés à la main avaient trois rayons et quatre marges ; passer « en cours » de
    // l'ambre au bleu a demandé de retoucher six fichiers. Le ton (`info`, `warning`, `danger`) se dit à
    // Notice, qui choisit fond, contour et rôle annoncé. Seule une pastille (`text-xs`) garde son fond doux.
    const soft = /(?:class(?:Name)?\s*=\s*|['"`])[^\n]*?\bbg-(?:info|warning|danger|success)-soft\b[^\n]*/g;
    expect(everywhere(soft, (m, path) => !path.includes('/ui/') && !/\btext-xs\b|\{pastille\}/.test(m[0]))).toEqual([]);
  });
  test('champs, boutons et sélecteurs segmentés d’une même rangée ont la même hauteur', () => {
    // Un champ de 44 px à côté d'un bouton de 40 px : la rangée « lien TikTok + Récupérer » était en escalier.
    const ui = read(`${DIR}/ui.ts`);
    const button = Number(read(`${DIR}/ui/Button.svelte`).match(/: 'h-(\d+) px-4 text-sm'/)[1]);
    expect(Number(ui.match(/fieldBase =\s*'min-h-(\d+) /)[1])).toBe(button);
    // Le groupe n'a pas de bordure (anneau intérieur) : sa hauteur est sa marge plus celle d'un segment.
    const group = ui.match(/segmentGroup = '([^']+)'/)[1];
    expect(group.split(' ').filter((c) => c.startsWith('border'))).toEqual([]);
    const pad = Number(group.match(/\bp-(\d+)\b/)[1]);
    expect(Number(ui.match(/segment =\s*'min-h-(\d+) /)[1]) + 2 * pad).toBe(button);
  });
});

describe('un écran assemble des blocs (DESIGN.md, section 4)', () => {
  test('aucun composant ne dépasse 260 lignes, Kit UI compris', () => {
    // Produire a atteint 547 lignes et Créer 462 : mise en page, états et détails mêlés, chaque retouche
    // relisait tout l'écran. Au-delà du seuil, on extrait un bloc dans produce/, create/ ou un dossier voisin.
    const long = files.filter((f) => f.name.endsWith('.svelte') && f.lines.length > 260);
    expect(long.map((f) => `${f.name}  ${f.lines.length} lignes`)).toEqual([]);
  });
});

describe('couleurs (DESIGN.md, section 2)', () => {
  const NAMED =
    /(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|from|via|to|outline|decoration|accent|caret|divide|shadow)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?:\/\d+)?/g;
  const veil = 'backdrop:bg-black/60';

  test('aucune couleur Tailwind fixe hors de PhonePreview : un jeton du thème à la place', () => {
    const found = files.flatMap(({ name, lines }) =>
      outsidePhone(name)
        ? lines.flatMap((l, i) => [...l.matchAll(NAMED)].filter((m) => m[0] !== veil).map((m) => `${name}:${i + 1}  ${m[0]}`))
        : [],
    );
    expect(found).toEqual([]);
  });
  test('aucune couleur écrite en hex, rgb ou hsl hors de PhonePreview', () => {
    expect(hits(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/g, outsidePhone)).toEqual([]);
  });
  test('chaque dialogue garde le voile prévu pour sa vue', () => {
    const count = (text, part) => text.split(part).length - 1;
    const odd = files.map(({ name, lines }) => [name, lines.join('\n')]).filter(([, text]) => count(text, '<dialog') !== count(text, veil));
    expect(odd.map(([name]) => name)).toEqual([]);
  });
});

describe('mise en page (DESIGN.md, section 5)', () => {
  test('aucun point de rupture : l’app se juge agrandie, une rangée passe à la ligne d’elle-même', () => {
    expect(hits(/(?<![\w-])(?:max-)?(?:sm|md|lg|xl|2xl):[\w[-]/g)).toEqual([]);
    expect(read('src/styles/theme.css')).not.toMatch(/@media[^{]*(?:min|max)-width/);
  });
});

describe('typographie (DESIGN.md, section 3)', () => {
  test('aucune taille de texte hors de l’échelle 13 / 15 / 18 / 24 / 32 / 44', () => {
    expect(hits(/text-\[[\d.]+(?:px|rem|em|cqh|vh|vw)\]|font-size/g, outsidePhone)).toEqual([]);
    // L'échelle elle-même : la changer se décide dans DESIGN.md
    const sizes = [...read('src/styles/theme.css').matchAll(/--text-[\w-]+:\s*(\d+)px/g)].map((m) => Number(m[1]));
    expect([...new Set(sizes)]).toEqual([13, 15, 18, 24, 32, 44]);
  });
  test('Unbounded seulement sur les titres de dialogue et le nom de l’app', () => {
    const allowed = (name, line) =>
      (/<h2[\s>]/.test(line) && /<[dD]ialog\s/.test(read(`${DIR}/${name}`))) ||
      name === 'Brand.svelte' ||
      // Le kit montre la police elle-même
      (name === 'kit/Theme.svelte' && /Unbounded, nom de ClipClap/.test(line));
    expect(hits(/font-display/g, (name, line) => !allowed(name, line))).toEqual([]);
  });
  test('le nom du film garde une ligne dans le bandeau, la page Kit garde son grand titre', () => {
    // Le bandeau tient sur une ligne avec les étapes : un titre de 32 px les repousserait sous la navigation.
    const style = (name) => (name === 'Kit.svelte' ? 'text-2xl font-semibold tracking-tight text-fg' : 'text-base font-semibold text-fg');
    expect(hits(/<h1\b/g, (name, line) => !line.includes(style(name)))).toEqual([]);
    // Un titre long se coupe : il ne pousse jamais les étapes à la ligne.
    expect(read(`${DIR}/Bandeau.svelte`)).toMatch(/<h1[^>]*class="[^"]*\btruncate\b[^"]*"[^>]*>\{title\}<\/h1>/);
  });
  test('aucun libellé en capitales', () => {
    expect(hits(/(?<![\w-])(?:uppercase|small-caps)(?![\w-])/g, () => true)).toEqual([]);
  });
});

describe('profondeur (DESIGN.md, section 6)', () => {
  // Seuls flottent les dialogues, les menus et les messages éphémères. Les cartes restent sans ombre.
  const FLOATING = {
    'Button.svelte': 'shadow-halo',
    'Toast.svelte': 'shadow-lg',
  };
  test('une ombre seulement sur les dialogues, le menu flottant et le message éphémère', () => {
    const SHADOW = /(?<![\w-])(?:[\w-]+:)*(?:drop-)?shadow(?:-[\w/[\].-]+)?(?![\w-])/g;
    const found = files.flatMap(({ name, lines }) =>
      lines.flatMap((l, i) =>
        [...l.matchAll(SHADOW)]
          .filter((m) => !new RegExp(`^(?:${FLOATING[name] || '$^'})$`).test(m[0]) || l.includes('{card}'))
          .map((m) => `${name}:${i + 1}  ${m[0]}`),
      ),
    );
    expect(found.filter((f) => !f.startsWith(PHONE))).toEqual([]);
  });
});

describe('bandeau du haut (DESIGN.md, section 5)', () => {
  // Le titre, l’activité et les étapes restent visibles quand la page défile. Un bloc collé en haut
  // sans compter le bandeau passerait dessous : l’inspecteur de scène ou une erreur deviendraient illisibles.
  test('un bloc collant du contenu se place sous le bandeau', () => {
    // Le rail est à côté du contenu, pas dessous : il colle au haut de la fenêtre.
    const HORS_CONTENU = ['Bandeau.svelte', 'Rail.svelte'];
    // Le titre de l’inspecteur colle au haut de sa fiche, qui défile seule et se place déjà sous le bandeau.
    const DANS_LA_FICHE = '<header class="sticky -top-5 z-10 -mx-5 -mt-5 ';
    const found = files
      .filter(({ name }) => !HORS_CONTENU.includes(name))
      .flatMap(({ name, lines }) =>
        lines.flatMap((l, i) =>
          /\bsticky\b/.test(l) && /\btop-/.test(l) && !/var\(--bandeau|top-sous-bandeau/.test(l) && !l.includes(DANS_LA_FICHE)
            ? [`${name}:${i + 1}`]
            : [],
        ),
      );
    expect(found).toEqual([]);
  });

  // Un bloc collant en haut de page descend dès l’ouverture si son écart dépasse celui de la page :
  // le menu des Réglages était 4 px plus bas que la carte voisine.
  test('un bloc collant commence à la même hauteur que la page', () => {
    const [, colle] = read('src/styles/theme.css').match(/--spacing-sous-bandeau: calc\(var\(--bandeau, 0px\) \+ (\d+)px\)/);
    const [, page] = read('src/components/App.svelte').match(/class="mt-(\d+) w-full gap-cartes px-page/);
    expect(Number(colle)).toBe(Number(page) * 4);
  });
});

describe('texte venu de l’extérieur (AGENTS.md)', () => {
  test('{@html} seulement avec renderMd(), qui échappe tout : la page du studio a accès aux API Chrome', () => {
    expect(hits(/\{@html\s+(?!renderMd\()/g)).toEqual([]);
  });
});

/** Balises ouvrantes d'un composant, attributs compris : une accolade peut contenir « > » ou « => » */
function openTags(text) {
  const tags = [];
  for (const m of text.matchAll(/<([a-z][\w:.-]*)(?=[\s>])/g)) {
    let depth = 0;
    let quote = '';
    let i = m.index + m[0].length;
    for (; i < text.length; i++) {
      const c = text[i];
      if (quote) quote = c === quote ? '' : quote;
      else if (depth === 0 && (c === '"' || c === "'")) quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    const end = text.slice(i).search(new RegExp(`</${m[1]}\\s*>`));
    tags.push({
      tag: m[1],
      attrs: text.slice(m.index, i + 1),
      body:
        end < 0
          ? ''
          : text
              .slice(i + 1, i + end)
              .replace(/\s+/g, ' ')
              .trim(),
    });
  }
  return tags;
}
const markup = files
  .filter((f) => f.name.endsWith('.svelte'))
  .flatMap(({ name, lines }) => openTags(lines.join('\n').replace(/<script[\s\S]*?<\/script>/, '')).map((t) => ({ name, ...t })));

describe('états et accessibilité (DESIGN.md, section 7)', () => {
  test('un bouton désactivé dit pourquoi : un title, ou un texte affiché à côté', () => {
    // Ici la raison est écrite sous le bouton (« Ajoute d'abord la vidéo… ») ou dans le bloc d'avancement voisin
    const EXPLAINED_NEARBY = ['Recommencer avec Claude', "Demander l'adaptation à Claude", "C'est bon : générer le package"];
    const mute = markup
      .filter((t) => t.tag === 'button' && /\sdisabled[\s=>]/.test(t.attrs) && !/\stitle=/.test(t.attrs))
      .filter((t) => !EXPLAINED_NEARBY.includes(t.body))
      .map((t) => `${t.name}  ${t.body}`);
    expect(mute).toEqual([]);
  });
  test('une zone qui défile a un nom, et le focus du clavier si elle ne contient pas que des boutons', () => {
    // Le sélecteur ne contient que des boutons : le focus la fait défiler, un arrêt de tabulation en plus gênerait
    const BUTTONS_ONLY = [
      'Rail.svelte',
      'CharacterLibrary.svelte',
      'FilmStrip.svelte',
      'FriseTemps.svelte',
      'StoryboardDialog.svelte',
      'TakeStrip.svelte',
      'miniatures/Versions.svelte',
      'produce/ListeScenes.svelte',
    ];
    const scrolling = markup.filter((t) => /(?<![\w-])overflow-(?:[xy]-)?(?:auto|scroll)(?![\w-])/.test(t.attrs));
    expect(scrolling.length).toBeGreaterThan(0);
    const bad = scrolling
      .filter((t) => !/aria-label=/.test(t.attrs) || !(/tabindex="0"/.test(t.attrs) || BUTTONS_ONLY.includes(t.name)))
      .map((t) => `${t.name}  ${t.attrs.replace(/\s+/g, ' ').slice(0, 90)}`);
    expect(bad).toEqual([]);
  });
  test("les états d'une tâche viennent de states.ts : un seul vocabulaire, symbole et mot", async () => {
    const { STATES } = await import('../src/lib/states');
    // Un mot d'état réécrit dans un composant finit par diverger (« en attente » pour « à faire »)
    const words = [...Object.values(STATES).map((s) => s.word), 'en attente', 'en échec'];
    const rewritten = files
      .filter(
        (f) =>
          ['ProduceView.svelte', 'FilmStrip.svelte', 'JobActions.svelte', 'Thumb.svelte'].includes(f.name) || f.name.startsWith('produce/'),
      )
      .flatMap(({ name, lines }) =>
        lines.flatMap((l, i) =>
          words.filter((w) => new RegExp(`['"\`>]\\s*(?:[✓…✕!○–] )?${w}\\s*['"\`<]`, 'i').test(l)).map((w) => `${name}:${i + 1}  ${w}`),
        ),
      );
    expect(rewritten).toEqual([]);
    // Une pastille de couleur sans symbole ne dit rien à qui ne distingue pas le vert du rouge
    expect(read(`${DIR}/EtatVisuel.svelte`)).not.toMatch(/rounded-full \{status\.dot\}/);
    expect(read(`${DIR}/EtatVisuel.svelte`)).toMatch(/STATES\[/);
  });
  test("une erreur du journal porte le symbole d'échec, pas seulement du rouge", () => {
    expect(read(`${DIR}/produce/JournalFilm.svelte`)).toMatch(/enErreur\(e\)\}<StatusBadge status="error"/);
    const journal = read(`${DIR}/TroubleshootingLog.svelte`);
    expect(journal).toContain('<CircleX');
    expect(journal).toContain('<span class="sr-only">Échec</span>');
  });
});

describe('Kit UI (DESIGN.md, section 4)', () => {
  const kit = files
    .filter(({ name }) => name === 'Kit.svelte' || name.startsWith('kit/'))
    .map(({ lines }) => lines.join('\n'))
    .join('\n');
  test('chaque motif du guide et des fiches d’écran est rendu sur la page Kit UI, sous le même nom', () => {
    // Le kit est ce qu'un agent ou un humain regarde avant d'écrire un écran : un motif absent sera réinventé
    const motifs = motifsKit();
    expect(motifs.length).toBeGreaterThan(15);
    // Le composant intégré porte déjà son propre titre. Le parcours D04 en vérifie l’unicité.
    const library = 'Bibliothèque de personnages';
    expect(kit).toContain('<Adaptation');
    expect(read(`${DIR}/CharacterLibrary.svelte`)).toContain(`${library}</h3>`);
    expect(motifs.filter((m) => m !== library && !kit.includes(`motif('${m}')`) && !kit.includes(`motif("${m}")`))).toEqual([]);
  });
  test('chaque classe de ui.ts y est montrée', () => {
    const exported = [...read(`${DIR}/ui.ts`).matchAll(/export const (\w+)/g)].map((m) => m[1]);
    expect(exported.filter((c) => !new RegExp(`\\{${c}\\}|class=\\{${c}\\}`).test(kit))).toEqual([]);
  });
  test('une seule action principale par carte, kit compris', () => {
    const cards = kit.split(/<section /).slice(1);
    expect(cards.map((c) => c.split('variant="primary"').length - 1).filter((n) => n > 1)).toEqual([]);
  });
});

describe('Produire : ce qui demande un geste passe avant le reste', () => {
  // Une production se surveille de loin : en revenant sur l'onglet, ce qu'il faut régler doit se lire
  // sans défiler, et le détail d'une scène doit suivre la frise où on vient de cliquer.
  const view = read('src/components/ProduceView.svelte');
  const body = view.slice(view.indexOf('{#if P}'));
  const at = (needle) => {
    const i = body.indexOf(needle);
    expect(i, needle).toBeGreaterThan(-1);
    return i;
  };
  test('« À régler » reste à l’écran à toutes les étapes, et la scène choisie juste après la frise', () => {
    // Au montage, l’en-tête d’avancement n’est pas affiché : une liste rangée dans l’étape passait inaperçue.
    // Elle vit dans la file de production, collée en bas et montée une seule fois, hors des branches d’étape.
    expect(read('src/components/produce/ProblemList.svelte')).toContain('aria-label="À régler"');
    const file = read('src/components/produce/FileProduction.svelte');
    expect(file).toContain('<ProblemList');
    expect(file).toMatch(/<section aria-label="Avancement"[^>]*class="sticky bottom-0/);
    expect(body.split('<FileProduction').length).toBe(2);
    expect(body.includes('<ProblemList')).toBe(false);
    expect(at('<LeFilm')).toBeLessThan(at('<SceneInspector'));
  });
  test('la scène choisie est un inspecteur à côté de la frise : cliquer une scène ne fait pas défiler', () => {
    // Sous la frise, le détail tombait sous le bas d'un écran de 800 px : on cliquait, rien ne semblait changer
    const inspector = read('src/components/produce/SceneInspector.svelte');
    const detail = inspector.slice(inspector.indexOf('id="detail"'), inspector.indexOf('id="detail"') + 200);
    expect(detail).toMatch(/col-start-2/);
    expect(detail).toMatch(/row-start-1/);
    expect(detail).toMatch(/sticky/);
    // L’alerte de copie ne s'intercale pas entre la frise et la scène ; la miniature a son studio.
    expect(read('src/components/miniatures/StudioFilm.svelte')).toContain('id="job-mini"');
    expect(read('src/components/produce/Deliverables.svelte')).not.toContain('miniatures/');
    expect(at('<SceneInspector')).toBeLessThan(body.indexOf('<Deliverables', at('<SceneInspector')));
  });
  test('les planches à faire passent avant le film ; prêtes, elles ne vivent que dans leur onglet', () => {
    expect(at('{#if !d1}<SheetList')).toBeLessThan(at('<LeFilm'));
    expect(body.split('<SheetList')).toHaveLength(2);
  });
});

describe('Produire : une section regroupe, une carte se manipule (DESIGN.md, section 4)', () => {
  // Des cadres dans des cadres brouillaient ce qui se clique : la tâche à régler, la scène, l’inspecteur
  // doivent rester les seules boîtes. Les sections qui les contiennent n’ont qu’un titre souligné.
  const sections = {
    'produce/ProduceStatus.svelte': 'aria-label="Étape en cours"',
    'produce/LeFilm.svelte': 'aria-labelledby="tFilm"',
    'produce/SheetList.svelte': 'aria-labelledby="tChars"',
  };
  test.each(Object.entries(sections))('%s : la section n’est pas une carte et son titre porte le trait', (name, needle) => {
    // L’en-tête d’étape (StepHead) porte lui-même le trait sous son titre.
    const src = read(`src/components/${name}`);
    const open = src.slice(src.indexOf(`<section ${needle}`), src.indexOf('>', src.indexOf(`<section ${needle}`)) + 1);
    expect(open, needle).not.toBe('');
    expect(open).not.toMatch(/\{card\}|rounded-card|bg-card/);
    expect(src.slice(src.indexOf(`<section ${needle}`))).toMatch(/sectionHead|<StepHead/);
  });
  test('« À vérifier » est une section, pas une carte', () => {
    const view = read('src/components/Verifications.svelte');
    const open = view.slice(view.indexOf('<section'), view.indexOf('>', view.indexOf('<section')));
    expect(open).toContain('aria-labelledby');
    expect(open).not.toMatch(/\{card\}/);
  });
});

describe('Importer : le texte collé reste sous les yeux', () => {
  // Après un refus, l'utilisateur doit voir ce qu'il a réellement collé et le corriger sur place,
  // sans retourner le chercher dans son document.
  const src = read('src/components/ImportDialog.svelte');
  test('la zone de collage est un vrai champ, qui garde sa valeur', () => {
    expect(src).toMatch(/<textarea[^>]*\n?[\s\S]*?bind:value=\{text\}/);
    expect(src).not.toMatch(/textContent\s*=\s*''/);
    expect(src).not.toMatch(/contenteditable/);
  });
});

describe('Produire : le bouton principal suit la décision à prendre', () => {
  test("une demande à récupérer passe avant le bouton de l'étape : jamais deux actions principales", () => {
    // Sinon le bouton principal invite à générer une vidéo qui existe peut-être déjà
    const head = read('src/components/produce/ProduceStatus.svelte');
    const file = read('src/components/produce/FileProduction.svelte');
    // L’en-tête d’étape cède sa place dès qu’une demande attend : le bouton de la file devient la seule action principale.
    // À la première dépense, l’essai d’une seule scène est l’action principale : le lot lui laisse sa place.
    expect(head.match(/<Button[^>]*variant=\{premier \? 'secondary' : 'primary'\}/g)).toHaveLength(1);
    expect(head).not.toContain('variant="primary"');
    expect(head).toMatch(/<Lot [^>]*\{premier\}/);
    expect(head).toMatch(/const libre = \$derived\([^;]*!late\);/);
    expect(head).toMatch(/\{#if libre && [^}]*\}\{@render primary\(\)\}/);
    expect(file.match(/<Button[^>]*variant="primary"/g)).toHaveLength(1);
    expect(file.indexOf('{:else if late}')).toBeGreaterThan(-1);
    expect(file.indexOf('{:else if late}')).toBeLessThan(file.indexOf('variant="primary"'));
    // Les autres blocs de l'écran n'ajoutent pas une seconde action principale. Une fenêtre ouverte a la sienne.
    const horsFenetre = (f) => f.lines.join('\n').replace(/<Dialog[\s\S]*?<\/Dialog>/g, '');
    // Pendant la validation des images, l’action descend dans la barre du bas : l’en-tête la lui laisse.
    expect(head).toMatch(/\{#if [^}]*!validation[^}]*\}\{@render primary\(\)\}/);
    expect(read('src/components/ProduceView.svelte')).toMatch(
      /validation=\{aValider\|\|versMiniature\}[\s\S]*\{#if versMiniature\}<BarreMiniature [\s\S]*?\/>\s*\{:else if aValider\}\s*<BarreValidation /,
    );
    // L’export et la publication sont des onglets à part, sans en-tête de production : chacun a la sienne.
    const onglets = ['produce/ExportFilm.svelte', 'produce/EnvoiTelephone.svelte'];
    const others = files.filter(
      (f) =>
        f.name === 'ProduceView.svelte' ||
        (f.name.startsWith('produce/') &&
          ![
            'produce/ProduceStatus.svelte',
            'produce/FileProduction.svelte',
            'produce/BarreValidation.svelte',
            // Avant la validation, à la même place : les deux barres ne s’affichent jamais ensemble.
            'produce/BarreMiniature.svelte',
            // Les planches prêtes : pas d’en-tête de production, et l’action s’efface devant une planche à récupérer (`late`).
            'produce/OngletPlanches.svelte',
            'produce/ProblemList.svelte',
            ...onglets,
          ].includes(f.name)),
    );
    // Une vidéo refusée : la suite du lot se propose sous sa cause (`suite`), et l’en-tête la lui laisse.
    expect(head).toMatch(/\{#if [^}]*!enBas[^}]*\}\{@render primary\(\)\}/);
    // Une seule cause à corriger : « Modifier la scène » passe devant la relance, qui serait payée pour rien.
    const problemes = read('src/components/produce/ProblemList.svelte');
    expect(problemes.match(/variant=\{aCorriger \? 'secondary' : 'primary'\}/g)).toHaveLength(1);
    expect(problemes).not.toContain('variant="primary"');
    expect(others.filter((f) => horsFenetre(f).includes('variant="primary"')).map((f) => f.name)).toEqual([]);
  });
});

describe("Accueil : une seule porte d'entrée en bleu", () => {
  test("« Nouveau projet » s'efface quand la page porte déjà l'action principale", () => {
    // Deux boutons bleus qui font la même chose : l'utilisateur hésite dès le premier écran
    expect(read('src/components/ProjectsView.svelte')).not.toContain('variant="primary"');
  });
  test('le bouton Nouveau projet de la page Projets brille sans le dégradé, réservé à l’action de l’écran', () => {
    // Un « + » en dégradé ferait deux actions principales sur chaque écran
    expect(read('src/components/ProjectsView.svelte')).toContain('variant="halo"');
    expect(read('src/components/ui/Button.svelte').match(/halo: '([^']+)'/)[1]).not.toMatch(/bg-drama/);
  });
  test("l'accueil parle de la vidéo à adapter, pas du « package » que l'utilisateur ne connaît pas encore", () => {
    const hero = read('src/components/CreateView.svelte').match(/<h2 id="tHero"[^>]*>([^<]+)</)[1];
    expect(hero).not.toMatch(/package/i);
  });
});

test('un lecteur d’écran ne doit pas réannoncer les commandes et les listes à chaque étape', () => {
  for (const name of ['MontagePanel', 'Deliverables', 'ProblemList', 'ProduceStatus']) {
    const source = read(`src/components/produce/${name}.svelte`);
    expect(source).not.toMatch(/<(?:section|ul|ol|div)\b[^>]*(?:role="status"|aria-live="polite")/);
  }
});

test('les fenêtres de création et de reprise partagent le même cadre et le même titre', () => {
  const dialogs = files.filter((f) => f.lines.join('\n').includes('<Dialog '));
  expect(dialogs.length).toBeGreaterThanOrEqual(15);
  for (const { name, lines } of dialogs) {
    const source = lines.join('\n').split('<Dialog ')[1].split('</Dialog>')[0];
    expect(source, name).toContain('heading=');
    expect(source, name).not.toMatch(/<(header|footer)\b/);
  }
  const frame = read('src/components/ui/Dialog.svelte');
  expect(frame).toMatch(/<h2[^>]+font-display text-lg font-bold/);
  expect(frame.indexOf('<h2')).toBeLessThan(frame.indexOf('{@render children()}'));
  expect(read('src/components/ui/Dialog.svelte')).toContain('backdrop:bg-black/60');
});

test('les fenêtres gardent les mêmes marges et la même bordure', () => {
  expect(files.filter((f) => f.lines.some((line) => /<dialog\b/.test(line))).map((f) => f.name)).toEqual([]);
  for (const name of ['create/DecrirePersonnage', 'GenerationDialog', 'ImportDialog', 'ProjectEdit', 'StudioTransfer']) {
    const source = read('src/components/' + name + '.svelte');
    const actions = [...source.matchAll(/<div class=\{dialogActions\}>([\s\S]*?)<\/div>/g)];
    expect(actions.length, name).toBeGreaterThan(0);
    for (const [, body] of actions) {
      const last = body.slice(body.lastIndexOf('<Button'));
      expect(last, name).toMatch(/primary|danger/);
    }
  }
});
