export const stages = [
  'Source',
  'Personnages',
  'Adaptation',
  'Scénario',
  'Planches',
  'Images',
  'Miniature',
  'Vidéos',
  'Montage',
  'Export',
] as const;

/** Les cinq étapes du film. Les anciennes étapes (`stages`) en deviennent les onglets : elles gardent leur écran. */
export const etapes = [
  { name: 'Source', from: 0, to: 0 },
  { name: 'Histoire', from: 1, to: 3 },
  { name: 'Visuels', from: 4, to: 6 },
  { name: 'Animation', from: 7, to: 7 },
  { name: 'Montage', from: 8, to: 9 },
] as const;

export const etapeOf = (step: number) => etapes.findIndex((e) => step <= e.to);

/** Onglet ouvert par un clic sur une étape : son dernier onglet atteint, là où le travail s’est arrêté.
 * La miniature n’est jamais le travail en cours : Visuels rouvre les images. */
export function ongletOf(etape: number, reached: number) {
  const { from, to } = etapes[etape];
  const i = Math.max(from, Math.min(reached, to));
  return stages[i] === 'Miniature' ? i - 1 : i;
}

/** Étape atteinte affichée par le bandeau : un MP4 vérifié termine le montage, la dernière étape. */
export const etapeAtteinte = (onglet: number, filmPret: boolean) => (filmPret && onglet === stages.length - 1 ? stages.length : onglet);

/** Un onglet s’ouvre une fois atteint. La miniature se règle dès que les visuels commencent, avant ses images. */
export function ongletOuvert(i: number, reached: number) {
  return i <= reached || (stages[i] === 'Miniature' && reached >= etapes[etapeOf(i)].from);
}

/** Compteur d’une étape : la somme de ses onglets (Visuels = planches et images). */
export function etapeCounts(counts: Record<number, string>) {
  const out: Record<number, string> = {};
  etapes.forEach(({ from, to }, e) => {
    let done = 0;
    let total = 0;
    for (let i = from; i <= to; i++) {
      const [d, t] = (counts[i] ?? '').split('/').map(Number);
      if (t) {
        done += d;
        total += t;
      }
    }
    if (total) out[e] = `${done}/${total}`;
  });
  return out;
}

type Counted = { group: string; kind: string; out: string };
/** Fichiers prêts sur le total, par étape de production. Une étape sans fichier à créer n’a pas de compteur. */
export function stepCounts(jobs: readonly Counted[], ready: Record<string, unknown>) {
  const rows: [(typeof stages)[number], (j: Counted) => boolean][] = [
    ['Planches', (j) => j.group === 'char'],
    ['Images', (j) => j.group === 'scene' && j.kind === 'image'],
    ['Vidéos', (j) => j.kind === 'video'],
  ];
  const counts: Record<number, string> = {};
  for (const [name, match] of rows) {
    const list = jobs.filter(match);
    if (list.length) counts[stepOf(name)] = `${list.filter((j) => ready[j.out]).length}/${list.length}`;
  }
  return counts;
}

export const stepOf = (name: (typeof stages)[number]) => stages.indexOf(name);

export function productionStage(clips: boolean, sheets: boolean, images: boolean, approved: boolean) {
  if (clips) return stepOf('Montage');
  if (!sheets) return stepOf('Planches');
  // La validation des images se fait dans l’étape Images, en galerie : elle n’ouvre pas d’étape à part.
  return stepOf(images && approved ? 'Vidéos' : 'Images');
}

/** Repère au-dessus du titre d’étape : l’étape, puis l’onglet quand elle en a plusieurs et qu’il ne répète pas son nom. */
export function stepPath(step: number) {
  const { name, from, to } = etapes[etapeOf(step)];
  return from === to || name === stages[step] ? name : `${name} · ${stages[step]}`;
}

/** Titre de l’étape Images tant que ses images attendent la validation. */
export const approvalTitle = 'Valide les images';

/** Étape Animation une fois toutes les vidéos reçues : on y revient pour regarder et retoucher, plus pour générer. */
export const videosPretes = {
  title: 'Tes vidéos sont prêtes',
  sub: 'Choisis une scène pour la retoucher. La musique et les sous-titres se règlent au montage.',
};

/** Onglet Export une fois le MP4 créé : il ne reste qu’à le regarder et à le publier. */
export const filmPret = {
  title: 'Ton film est prêt',
  sub: 'Regarde-le à gauche, puis publie-le sur TikTok avec la musique et le texte à droite.',
};

/** Ce que l’étape demande, à l’impératif : le titre de l’en-tête d’étape. */
export const stepTitles = [
  'Prépare la source',
  'Choisis tes personnages',
  'Relis l’adaptation',
  'Écriture du scénario',
  'Génère les planches',
  'Génère les images de départ',
  'Règle la miniature',
  'Génère les vidéos',
  'Vérifie le montage',
  'Exporte le film',
] as const;

/** En-tête de l’écran Créer : il suit ce que le brouillon attend, pas seulement le numéro de l’étape.
 * Parti d’une idée (`idea`), il n’y a pas de source à adapter : on demande et on relit une histoire. */
export function createHead(
  step: number,
  s: { video: boolean; chat: boolean; writing: boolean; concepts: boolean; resume: boolean; writer: string; idea?: boolean },
) {
  const ask = s.idea ? 'demande une histoire' : 'demande l’adaptation';
  const work = s.idea ? 'ton histoire' : 'l’adaptation';
  if (step === 0) {
    if (s.idea) return { title: 'Décris ton idée', sub: `Une phrase suffit. Choisis comment la développer, puis ${ask}.` };
    return s.video
      ? { title: 'Vérifie la source', sub: 'Relis la transcription et les images clés, puis choisis tes personnages.' }
      : { title: stepTitles[0], sub: `Ajoute la transcription, choisis tes personnages, puis ${ask}.` };
  }
  if (step === 1) return { title: stepTitles[1], sub: `Prends un style dans la bibliothèque ou décris le tien, puis ${ask}.` };
  if (step === 2) {
    if (!s.chat) return { title: `${s.writer} prépare ${work}`, sub: '' };
    if (s.concepts) return { title: 'Choisis un concept', sub: `${s.writer} écrira les scènes de l’idée choisie avant ta validation.` };
    return {
      title: s.idea ? 'Relis ton histoire' : stepTitles[2],
      sub: 'Demande des changements si besoin, puis valide pour écrire le scénario.',
    };
  }
  if (s.resume && !s.writing) return { title: 'Reprends l’import du scénario', sub: '' };
  return { title: `${s.writer} écrit le scénario`, sub: 'Aucune image n’est générée pendant l’écriture.' };
}
