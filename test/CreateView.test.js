import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import CreateView from '../src/components/CreateView.svelte';
import { draft } from '../src/lib/draft.svelte';
import { FILM_SCRIPT } from '../src/lib/sourceFilm';

test('la relecture garde le texte original et ouvre la production seulement après un import réussi', async () => {
  const raw = 'Claude responded: 🎬 Résumé de la vidéo source\n≡\n**Hook :** <img src=x>\nFin : **surprise**\nTon : léger';
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  draft.d.phase = 'chat';
  draft.d.turns = [
    { who: 'me', text: 'Adapte la vidéo' },
    { who: 'claude', text: raw },
  ];
  const generate = vi.spyOn(draft, 'generate').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const ondone = vi.fn();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone } });
  const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  try {
    // Les choix de la demande restent à portée, et en revenir ramène à la proposition sans rien relancer.
    expect(target.querySelector('#cTr')).toBeNull();
    target.querySelector('[aria-label="Modifier · Source"]').click();
    await tick();
    expect(target.querySelector('#cTr')).toBeTruthy();
    button('Revenir à la proposition').click();
    await tick();
    const proposal = target.querySelector('[aria-label="Échange avec Claude"]');
    expect(proposal.textContent).not.toMatch(/Claude responded|≡/);
    expect(proposal.querySelector('img')).toBeNull();
    expect(proposal.querySelector('h3').textContent).toContain('Résumé');
    expect(proposal.querySelectorAll('.metadata')).toHaveLength(3);
    expect(proposal.querySelector('.metadata').textContent).toContain('<img src=x>');
    expect(draft.d.turns[1].text).toBe(raw);
    expect(button('Envoyer la modification').disabled).toBe(true);
    const validate = button('Valider l’adaptation et écrire le scénario');
    validate.click();
    await tick();
    expect(ondone).not.toHaveBeenCalled();
    validate.click();
    await tick();
    expect(generate).toHaveBeenCalledTimes(2);
    expect(ondone).toHaveBeenCalledOnce();
    draft.d.phase = 'import';
    await tick();
    expect(button('Reprendre l’import du scénario')).toBeTruthy();
    expect(save).toHaveBeenCalled();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
  }
});

test('une description libre ne remplace le personnage qu’une fois validée', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', ecran: 'personnages' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    await tick();
    button('Décrire mon style').click();
    await tick();
    const choices = target.querySelectorAll('[aria-label="Idées de personnages"] button');
    expect(choices).toHaveLength(4);
    choices[1].click();
    await tick();
    expect(choices[1].getAttribute('aria-pressed')).toBe('true');
    expect(save).not.toHaveBeenCalled();
    expect(draft.d.ctype).toBe('');
    button('Utiliser ma description').click();
    await tick();
    expect(save).toHaveBeenCalledOnce();
    expect(draft.d.ctype).toBe('parfum humanoïde');
    // La bibliothèque laisse la place, et un clic la rouvre sans toucher à la description.
    const library = target.querySelector('[aria-label="Bibliothèque de personnages"]');
    expect(library.hidden).toBe(true);
    button('Choisir dans la bibliothèque').click();
    await tick();
    expect(library.hidden).toBe(false);
    expect(draft.d.ctype).toBe('parfum humanoïde');
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('le suivi montre le texte en direct sans interpréter ses balises ni annoncer chaque mot', async () => {
  draft.reset();
  draft.d.transcript = 'source';
  draft.busy = true;
  draft.status = 'ChatGPT prépare l’adaptation…';
  draft.live = { writer: 'chatgpt', since: Date.now() - 65000, phase: 'waiting', text: 'Scène 1 <img src=x>' };
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    await tick();
    const preview = target.querySelector('[aria-label="Réponse en cours de ChatGPT"]');
    expect(preview.textContent).toContain('<img src=x>');
    expect(preview.querySelector('img')).toBeNull();
    expect(preview.closest('[aria-live="polite"]')).toBeNull();
    expect(target.textContent).toMatch(/1 min 05 s/);
    expect(target.textContent.match(/Arrêter/g)).toHaveLength(1);
  } finally {
    await unmount(app);
    draft.busy = false;
    draft.status = '';
    draft.live = null;
    draft.reset();
  }
});

test('la bibliothèque permet de comparer les styles avant de remplacer le type libre dans la demande', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', ctype: 'parfum', changes: 'Au café', ecran: 'personnages' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const click = async (label) => {
    [...target.querySelectorAll('button')].find((b) => b.textContent.includes(label)).click();
    await tick();
  };
  try {
    const grid = target.querySelector('[aria-label="Styles de personnages"]');
    const search = target.querySelector('input[type=search]');
    const filter = async (value) => {
      search.value = value;
      search.dispatchEvent(new Event('input'));
      await tick();
    };
    expect(grid.querySelectorAll('[aria-pressed]')).toHaveLength(48);
    // La sélection et sa loupe restent accessibles, même si le filtre masque la vignette précédente.
    const stops = () => [...grid.querySelectorAll('button')].filter((b) => b.tabIndex === 0);
    expect(stops()).toHaveLength(2);
    await filter('introuvable');
    expect(grid.textContent).toContain('Aucun style trouvé');
    await filter('coeur');
    expect(stops()).toHaveLength(2);
    expect(grid.querySelectorAll('[aria-pressed]')).toHaveLength(1);
    grid.querySelector('[aria-haspopup="dialog"]').click();
    await tick();
    const prompt = target.querySelector('dialog[open] p').textContent;
    expect(prompt).toContain('bulles');
    expect(save).not.toHaveBeenCalled();
    await click('Choisir ce style');
    expect(save).toHaveBeenCalledOnce();
    expect(draft.firstMessage()).toContain(prompt);
    expect(draft.firstMessage()).toContain('Au café');
    expect(draft.firstMessage()).not.toContain('parfum');
    await click('Revenir à ma description');
    expect(save).toHaveBeenCalledTimes(2);
    expect(draft.firstMessage()).toContain('parfum');
    expect(draft.firstMessage()).not.toContain(prompt);
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('pendant une suite, le repère suit la scène en cours et garde le motif de la relance', async () => {
  draft.reset();
  draft.d.turns = [{ who: 'claude', text: 'Proposition' }];
  draft.busy = true;
  draft.status = 'ChatGPT poursuit le scénario…';
  draft.live = {
    writer: 'chatgpt',
    since: Date.now(),
    phase: 'waiting',
    text: '',
    package: { total: 10, retry: 'La réponse a été coupée.' },
  };
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const status = () => target.querySelector('footer [role=status]').textContent;
    expect(status().trim()).toBe('');
    await tick();
    expect(status()).toContain('La réponse a été coupée.');
    draft.live.text = '## SCÈNE 4 — La clé — 6 secondes\n### PROMPT IMAGE\n';
    await tick();
    expect(status()).toContain('Scène 4 sur 10 · Écriture des consignes pour l’image');
    draft.live.text += '### 🎬 Version normale : 6 s\n';
    await tick();
    expect(status()).toContain('Scène 4 sur 10 · Écriture des consignes pour la vidéo');
    expect(status()).toContain('La réponse a été coupée.');
    draft.live.text += '## 🖼️ MINIATURE\n';
    await tick();
    expect(status()).toContain('Miniature');
    expect(target.querySelector('#writeFilm')).toBeNull();
    expect(target.querySelector('#turns').closest('details').open).toBe(false);
    expect(status()).not.toContain('Scène 4');
  } finally {
    await unmount(app);
    draft.busy = false;
    draft.status = '';
    draft.live = null;
    draft.reset();
  }
});

test('lire une scène déjà écrite ne se fait pas interrompre par la suivante, et un bouton ramène à l’écriture', async () => {
  draft.reset();
  draft.d.turns = [{ who: 'claude', text: 'Proposition' }];
  draft.busy = true;
  draft.status = 'Claude écrit le scénario…';
  const scene = (n, texte) =>
    `## SCÈNE ${n} — Titre ${n} — 6 secondes\n### PROMPT IMAGE\n\`\`\`\n${texte}\n\`\`\`\n### Version normale : 6 s\n\`\`\`\nRÉPLIQUE 1 — LULU : "Réplique ${n}"\n\`\`\`\n`;
  draft.live = {
    writer: 'claude',
    since: Date.now(),
    phase: 'waiting',
    text: scene(1, 'Le quai <img src=x>') + scene(2, 'Le train'),
    package: { total: 3 },
  };
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const texte = () => target.querySelector('[aria-label="Réponse en cours de Claude"]');
  const onglets = () => target.querySelector('[aria-label="Parties du scénario"]');
  const bouton = (nom) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(nom));
  try {
    await tick();
    expect(texte().textContent).toContain('Titre 2');
    expect(bouton('Revenir au passage en cours')).toBeUndefined();
    // La scène 3 est annoncée : on la voit venir, sans pouvoir ouvrir un écran vide.
    expect([...onglets().querySelectorAll('button')].some((b) => /3/.test(b.textContent))).toBe(false);
    expect(onglets().textContent).toContain('Scène 3, à venir');
    bouton('Scène 1').click();
    await tick();
    expect(texte().textContent).toContain('Réplique 1');
    expect(texte().textContent).toContain('<img src=x>');
    expect(texte().querySelector('img')).toBeNull();
    draft.live.text += scene(3, 'La gare');
    await tick();
    expect(texte().textContent).toContain('Titre 1');
    bouton('Revenir au passage en cours').click();
    await tick();
    expect(texte().textContent).toContain('Titre 3');
    draft.live.text += '## 🖼️ MINIATURE\nMoment : la gare\n';
    await tick();
    expect(texte().textContent).toContain('Moment : la gare');
    // Le découpage en onglets ne doit pas être la seule lecture : le texte entier reste à un clic, relances comprises.
    expect(bouton('Lire le texte complet')).toBeUndefined();
    draft.live.package = { total: 3, recu: ['# HISTOIRE : Le quai\nMoteur : Secret'] };
    await tick();
    bouton('Histoire, écrit').click();
    await tick();
    bouton('Lire le texte complet').click();
    await tick();
    const brut = target.querySelector('dialog[open] textarea').value;
    expect(brut).toBe(`# HISTOIRE : Le quai\nMoteur : Secret\n\n${draft.live.text}`);
    // Figé à l’ouverture : une sélection ne doit pas sauter à chaque mot reçu.
    draft.live.text += 'La suite.\n';
    await tick();
    expect(target.querySelector('dialog[open] textarea').value).toBe(brut);
  } finally {
    await unmount(app);
    draft.busy = false;
    draft.status = '';
    draft.live = null;
    draft.reset();
  }
});

test('reprendre un ancien brouillon ne réattribue pas les propositions déjà reçues', async () => {
  draft.reset();
  draft.d.phase = 'chat';
  draft.d.turns = [{ who: 'claude', text: 'Le port' }];
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    expect(target.querySelector('#tChat').textContent).toContain('La proposition de Claude');
    expect(target.querySelector('footer').textContent).toContain('Modifications et scénario avec ChatGPT');
    draft.d.turns.push({ who: 'me', text: 'Change le décor' }, { who: 'chatgpt', text: 'La gare' });
    await tick();
    const replies = [...target.querySelectorAll('#turns li.md')].map((el) => el.textContent);
    expect(replies).toEqual([expect.stringMatching(/Claude.*Le port/s), expect.stringMatching(/ChatGPT.*La gare/s)]);
  } finally {
    await unmount(app);
    draft.reset();
  }
});

test('de bout en bout, chaque écran ajoute son choix au message et revenir en arrière n’en perd aucun', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', changes: 'Au café', ecran: 'source' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const click = async (label) => {
    const button = [...target.querySelectorAll('button')].find((b) => !b.closest('dialog') && b.textContent.includes(label));
    expect(button, label).toBeTruthy();
    button.click();
    await tick();
    await tick();
  };
  try {
    await click('Continuer');
    await click('Verre');
    await click('Continuer');
    // Le second choix s’ajoute au premier : la caméra ne remet pas l’ambiance en automatique.
    await click('Suspense');
    await click('Continuer');
    await click('Stable');
    expect(draft.d.regie).toMatchObject({ ambiance: 'Suspense', camera: 'Stable' });
    await click('Continuer');
    await click('90 à 110 s');
    await click('Continuer');
    await click('Avec de l’humour');
    await click('C’est le dernier épisode');
    // Ni le ton ni la fin ne remettent la durée en automatique.
    expect(draft.d.options).toEqual(['longue', 'humour', 'finale']);
    // Le bandeau ramène à un écran précédent (`goToStep`), comme le ferait sa troisième ligne.
    await app.goToStep('camera');
    await click('Continuer');
    await click('Continuer');
    await click('Continuer');
    expect(target.querySelectorAll('#askAdaptation')).toHaveLength(1);
    const text = draft.firstMessage();
    expect(text).toContain('verre soufflé');
    expect(text).toContain('Suspense');
    expect(text).toContain('répliques drôles');
    expect(text).toContain('aucun cliffhanger');
    expect(text).toContain('90 à 110 secondes');
    expect(text).not.toContain('même cliffhanger');
    expect(text).toContain('Au café');
    expect(save).toHaveBeenCalled();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

// Un créateur pressé ne règle rien : les choix par défaut doivent suffire à demander l’adaptation.
test('sans aucun réglage, six clics mènent de la source à la demande', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', ecran: 'source' });
  vi.spyOn(draft, 'save').mockResolvedValue();
  const demander = vi.spyOn(draft, 'startAdaptation').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    for (let i = 0; i < 6; i++) {
      [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Continuer').click();
      await tick();
    }
    expect(demander).not.toHaveBeenCalled();
    target.querySelector('#askAdaptation').click();
    expect(demander).toHaveBeenCalledOnce();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('changer de point de départ garde l’idée et la transcription déjà saisies', async () => {
  draft.reset();
  vi.spyOn(draft, 'save').mockResolvedValue();
  try {
    draft.partirDe('idee');
    draft.d.idea = 'Un match truqué';
    draft.partirDe('texte');
    draft.d.transcript = 'Une clé';
    // L’idée mise de côté ne part pas avec une transcription.
    expect(draft.firstMessage()).not.toContain('Un match truqué');
    draft.partirDe('idee');
    expect(draft.d.idea).toBe('Un match truqué');
    draft.partirDe('texte');
    expect(draft.d.transcript).toBe('Une clé');
  } finally {
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('le choix du concept remplace la validation du scénario et disparaît après le découpage', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', ecran: 'demande' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(text));
  try {
    expect(button('Adaptation fidèle').getAttribute('aria-pressed')).toBe('true');
    button('Réinventer le concept').click();
    await tick();
    expect(save).toHaveBeenCalled();
    expect(button('Demander trois concepts à ChatGPT')).toBeTruthy();
    draft.d.ecran = 'proposition';
    draft.d.phase = 'concepts';
    draft.d.turns = [{ who: 'claude', text: '## Concept 1 — A\n## Concept 2 — B\n## Concept 3 — C' }];
    await tick();
    // Chaque idée porte son bouton : le choix se fait là où on la lit, sans la retrouver plus bas.
    const choix = [...target.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Développer ce concept');
    expect(choix.map((b) => b.getAttribute('aria-label'))).toEqual(['1 — A', '2 — B', '3 — C'].map((t) => `Développer ce concept · ${t}`));
    expect(choix[1].parentElement.textContent).toContain('Concept 2 — B');
    expect(button('Valider l’adaptation et écrire le scénario')).toBeUndefined();
    draft.d.turns[0].cut = true;
    await tick();
    expect(button('Développer ce concept')).toBeUndefined();
    expect(button('Demander trois autres concepts')).toBeTruthy();
    draft.d.phase = 'chat';
    await tick();
    expect(button('Valider l’adaptation et écrire le scénario')).toBeTruthy();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('un passage de Whisper reste près de la source même si son libellé ne contient pas le mot transcription', async () => {
  draft.reset();
  draft.videoUrl = 'blob:test';
  draft.d.transcript = 'Ancien texte';
  draft.busy = true;
  draft.status = 'Passage 2 sur 3';
  draft.asr = { id: 'source', title: 'Transcription locale · français', stage: draft.status, since: Date.now() - 65000 };
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    await tick();
    const source = target.querySelector('#cTr').closest('section');
    expect(source.textContent).toContain('Passage 2 sur 3');
    expect(source.textContent).toContain('1 min 05 s');
    expect(source.querySelector('[aria-live="polite"]').textContent).not.toContain('1 min');
    expect(source.textContent).toContain('Arrêter');
    expect(target.textContent.match(/Passage 2 sur 3/g)).toHaveLength(1);
  } finally {
    await unmount(app);
    draft.busy = false;
    draft.status = '';
    draft.asr = null;
    draft.reset();
  }
});

test('avant envoi la demande rappelle chaque choix et ramène à son écran', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', options: ['longue'], changes: 'Au café', ecran: 'demande' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    expect(target.querySelector('dl').textContent).toContain('90 à 110 s');
    target.querySelector('[aria-label="Modifier · Durée"]').click();
    await tick();
    expect(target.querySelector('[aria-label="Durée du film"] [aria-pressed=true]').textContent).toContain('90 à 110 s');
    expect(save).toHaveBeenCalled();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('remplacer seulement la fin conserve le hook et la précision libre avant la validation', async () => {
  draft.reset();
  draft.d.phase = 'chat';
  draft.d.turns = [{ who: 'chatgpt', text: 'Le match' }];
  const options = vi
    .spyOn(draft, 'variantes')
    .mockResolvedValue({ accroches: ['A', 'B', 'C'], fins: ['Perdu', 'Gagné', 'Match nul'], accroche: 1, fin: 2, raison: 'La revanche' });
  const send = vi.spyOn(draft, 'askChange').mockResolvedValue(true);
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const click = async (text) => {
      [...target.querySelectorAll('button')].find((b) => b.textContent.includes(text)).click();
      await tick();
      await tick();
    };
    await click('3 accroches');
    target.querySelectorAll('input[name=Fin]')[2].dispatchEvent(new Event('change', { bubbles: true }));
    const ask = target.querySelector('#cAsk');
    ask.value = 'De nuit';
    ask.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    expect(target.querySelector('#writeFilm').disabled).toBe(true);
    await click('Envoyer la modification');
    expect(send.mock.calls[0][0]).toMatch(/Garde l’accroche actuelle.*Gagné.*De nuit/s);
    expect(target.querySelector('#writeFilm').disabled).toBe(false);
  } finally {
    await unmount(app);
    options.mockRestore();
    send.mockRestore();
    draft.reset();
  }
});

test('une liste incomplète ou une recommandation hors liste ne remplace jamais une proposition', async () => {
  const { lireVariantes } = await import('../src/lib/variantes');
  const v = { accroches: ['A', 'B', 'C'], fins: ['Perdu', 'Gagné', 'Match nul'], accroche: 1, fin: 2, raison: 'La revanche' };
  expect(lireVariantes(JSON.stringify(v))).toEqual(v);
  for (const bad of [{ fin: 4 }, { fins: ['A', 'a', 'C'] }, { accroches: ['A', null, 'C'] }, { accroches: ['A', 'B'] }])
    expect(lireVariantes(JSON.stringify({ ...v, ...bad }))).toBeUndefined();
});

test('partir d’une idée permet de demander une histoire sans passer par le lecteur vidéo', async () => {
  draft.reset();
  vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    button('Partir d’une idée').click();
    await tick();
    expect(target.querySelector('#cUrl,#cTr')).toBeNull();
    expect(button('Continuer').disabled).toBe(true);
    const idea = target.querySelector('textarea#sourcePanel');
    idea.value = 'Un match truqué';
    idea.dispatchEvent(new Event('input'));
    await tick();
    expect(button('Continuer').disabled).toBe(false);
    draft.d.ecran = 'demande';
    await tick();
    expect(target.querySelector('#askAdaptation').disabled).toBe(false);
    expect(draft.firstMessage()).toContain('Un match truqué');
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('pendant une transcription, joindre les images attend : l’enregistrer ferait refuser le texte transcrit', async () => {
  draft.reset();
  draft.d.frames = [{ t: 0, data: 'data:image/png;base64,AA==' }];
  draft.videoUrl = '/media/source';
  draft.busy = true;
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    await tick();
    const joindre = target.querySelector('#sourcePanel [role=switch][aria-label="Joindre les images à la demande"]');
    joindre.click();
    expect(save).not.toHaveBeenCalled();
    draft.busy = false;
    await tick();
    joindre.click();
    expect(save).toHaveBeenCalledOnce();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.busy = false;
    draft.reset();
  }
});

// Une minute ou moins ne rapporte rien sur TikTok, mais l’ancien brouillon reste celui du créateur.
test('un ancien brouillon à 45 s garde sa durée, ses rôles et sa précision tant qu’il n’y touche pas', async () => {
  draft.reset();
  const role = { nom: 'Le juge', accent: 'Québécois', debit: 'Posé' };
  Object.assign(draft.d, {
    transcript: 'Une clé',
    cible: 45,
    changes: 'Au café',
    regie: { roles: [role], ambiance: 'Suspense' },
    ecran: 'duree',
  });
  vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(text));
  try {
    await tick();
    expect(button('45 s').getAttribute('aria-pressed')).toBe('true');
    button('Continuer').click();
    await tick();
    expect(draft.d.cible).toBe(45);
    draft.d.ecran = 'demande';
    await tick();
    // Rien ne part sans se voir : la demande montre ces réglages, et les retirer les retire vraiment.
    for (const texte of ['Le juge', 'Au café', '45 s']) expect(target.querySelector('dl').textContent).toContain(texte);
    for (const texte of ['Québécois', 'Au café', 'DURÉE CIBLE : 45 s']) expect(draft.firstMessage()).toContain(texte);
    target.querySelector('[aria-label="Retirer · Rôles à part"]').click();
    target.querySelector('[aria-label="Retirer · Précision"]').click();
    await tick();
    expect(draft.firstMessage()).not.toMatch(/Québécois|Au café/);
    expect(draft.d.regie.ambiance).toBe('Suspense');
    expect(target.querySelector('[aria-label^="Retirer"]')).toBeNull();
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('un clic garde la durée conseillée et passe à la suite, sauf si le créateur a répondu autrement', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', duration: 95, ecran: 'duree' });
  vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.includes(text));
  try {
    await tick();
    button('Garder le conseil').click();
    await tick();
    expect(draft.d.options).toEqual(['longue']);
    expect(draft.d.ecran).toBe('ton');
    draft.d.ecran = 'duree';
    await tick();
    // Choisir l’automatique est une réponse : le conseil n’est plus l’action principale.
    button('Automatique').click();
    await tick();
    expect(button('Garder le conseil')).toBeUndefined();
    button('Continuer').click();
    await tick();
    expect(draft.d.options).toEqual([]);
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('coller des dialogues ne parle de vidéo que si le créateur en a une', async () => {
  draft.reset();
  vi.spyOn(draft, 'save').mockResolvedValue();
  draft.partirDe('texte');
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    await tick();
    expect(target.querySelector('#cTr')).toBeTruthy();
    const complement = target.querySelector('#cUrl').closest('details');
    expect(complement.open).toBe(false);
    // Une variante dont la vidéo manque doit le dire sans qu’on cherche.
    Object.assign(draft.d, { transcript: 'Scène 1', tsource: FILM_SCRIPT });
    await tick();
    expect(complement.open).toBe(true);
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('la comparaison aide à relire sans masquer les réserves, interpréter le texte ou valider à la place du créateur', async () => {
  draft.reset();
  draft.d.phase = 'chat';
  const avant = '## Répliques\n**Scène 1**\nTino : Je reste.\n**Scène 2**\nMuette.';
  const apres = 'Attention au raccord.\n' + avant.replace('reste.', 'pars. <img src=x>');
  draft.d.turns = [
    { who: 'claude', text: avant },
    { who: 'me', text: 'Modifie' },
    { who: 'chatgpt', text: apres, ecriture: { dureeMs: 61000, etape: 'Modification' } },
  ];
  const generate = vi.spyOn(draft, 'generate').mockResolvedValue(false);
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const dernier = target.querySelector('#turns li:last-child');
    expect(dernier.querySelector('#derniereReponse').textContent).toContain('1 min 01 s');
    const comparaison = dernier.querySelector('details');
    expect(comparaison.open).toBe(true);
    expect(comparaison.textContent).toContain('Je reste.');
    expect(comparaison.textContent).not.toContain('Muette.');
    expect(comparaison.querySelector('mark').textContent).toContain('reste.');
    expect(comparaison.textContent).toContain('Je pars. <img src=x>');
    expect(dernier.querySelector('img')).toBeNull();
    comparaison.open = false;
    expect(dernier.textContent).toContain('Attention au raccord.');
    expect(dernier.textContent).toContain('Muette.');
    expect(draft.d.turns.at(-1).text).toBe(apres);
    expect(generate).not.toHaveBeenCalled();
    draft.d.turns.at(-1).cut = true;
    await tick();
    expect(dernier.querySelector('details')).toBeNull();
    expect(dernier.textContent).toContain('Attention au raccord.');
  } finally {
    await unmount(app);
    generate.mockRestore();
    draft.reset();
  }
});
