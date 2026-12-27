export type ProfilEcriture = 'concepts' | 'scenario' | 'package';

// Le metaprompt du Studio reste la source unique. Les bornes désignent des débuts de ligne
// du guide livré, jamais des titres trouvés dans le brief ou dans les tours précédents.
type Extrait = readonly [debut: string, fin: string];
const identite: Extrait = ['# METAPROMPT', '# 🛠️ OUTILS DE PRODUCTION'];
const narration: Extrait = ['# 🔒 LOI ZÉRO', '# 📛 SYSTÈME DE NOMMAGE'];
const durees: Extrait = ['## 📏 DURÉE TOTALE', '**DIRECTION SONORE'];

// Les contraintes qui changent le découpage doivent être connues avant la validation.
// Garder notamment les entrées de champ, la scène chorale et la reprise d'un brouillon.
const reglesScenario = [14, 16, 18, 19, 28, 32, 38, 39, 40, 41, 42, 44, 58, 61, 66, 78, 79, 96, 97, 109, 111];

const profils: Record<Exclude<ProfilEcriture, 'package'>, Extrait[]> = {
  concepts: [identite, narration, durees],
  scenario: [
    identite,
    ['## PLAN DE RÉALISATION', 'Applique le MODULE DÉCOR'],
    narration,
    ['# 📛 SYSTÈME DE NOMMAGE', '# 🎬 PHASE 2'],
    durees,
    ['Pour chaque réplique, respecte le débit', '- La durée figure dans le titre'],
    ['## 🧱 COLONNE VERTÉBRALE', '# 👤 PERSONNAGES'],
    ['# 💬 RÈGLES DE DIALOGUE', '# 🎨 DIRECTIVES DE STYLE'],
  ],
};

export function profilEcriture(guide: string, profil: ProfilEcriture): string {
  // Inclut le contrat de lecture, les exemples de prompts vidéo et les règles de reprise, même après une coupure.
  if (profil === 'package') return guide;
  const lignes = guide.split('\n');
  const extraits: string[] = [];
  const borne = (prefixe: string) => {
    const correspond = (ligne: string) => ligne.startsWith(prefixe);
    const index = lignes.findIndex(correspond);
    return index === lignes.findLastIndex(correspond) ? index : -1;
  };
  let position = 0;
  for (const [debut, fin] of profils[profil]) {
    const i = borne(debut);
    const j = borne(fin);
    // Une édition du guide ne doit jamais livrer une sélection partielle ou désordonnée.
    if (i < position || j <= i) return guide;
    extraits.push(lignes.slice(i, j).join('\n').trim());
    position = j;
  }
  if (profil === 'scenario') {
    for (const n of reglesScenario) {
      const i = borne(`**RULE ${n} —`);
      if (i < position) return guide;
      extraits.push(lignes[i]);
      position = i + 1;
    }
  }
  return extraits.join('\n\n');
}
