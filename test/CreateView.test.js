import { mount, tick, unmount } from 'svelte';
import { expect, test, vi } from 'vitest';
import CreateView from '../src/components/CreateView.svelte';
import { draft } from '../src/lib/draft.svelte';

test('la relecture garde le texte original et ouvre la production seulement après un import réussi', async () => {
  const raw = 'Claude responded: 🎬 Résumé de la vidéo source\n≡\n**Hook :** <img src=x>\nFin : **surprise**\nTon : léger';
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
    expect(target.querySelector('#cUrl,input[accept="video/*"]')).toBeNull();
    button('Changer la source').click();
    await tick();
    expect(target.querySelector('#cUrl')).toBeTruthy();
    const edit = target.querySelector('[aria-label="Modifier · Transcription"]');
    expect(edit.getAttribute('aria-expanded')).toBe('false');
    edit.click();
    await tick();
    expect(edit.getAttribute('aria-expanded')).toBe('true');
    edit.click();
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
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
  }
});

test('la copie pour ChatGPT se confirme pendant deux secondes uniquement si le navigateur accepte le message', async () => {
  draft.reset();
  draft.d.transcript = 'Une clé';
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce().mockRejectedValueOnce(new Error('refus'));
  vi.useFakeTimers();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
    await tick();
    button('Décrire mon personnage').click();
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
    const copy = [...target.querySelectorAll('button')].find((b) => b.textContent.includes('Copier le message pour ChatGPT'));
    copy.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(write).toHaveBeenCalledWith(expect.stringContaining('Une clé'));
    expect(copy.textContent).toContain('Copié');
    await vi.advanceTimersByTimeAsync(1999);
    expect(copy.textContent).toContain('Copié');
    await vi.advanceTimersByTimeAsync(1);
    expect(copy.textContent).toContain('Copier');
    copy.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(write).toHaveBeenCalledTimes(2);
    expect(copy.textContent).not.toContain('Copié');
  } finally {
    await unmount(app);
    vi.useRealTimers();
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

test('la bibliothèque permet de comparer les styles avant de remplacer le type libre dans le message copié', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', ctype: 'parfum', changes: 'Au café' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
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
    expect(grid.querySelectorAll('[aria-pressed]')).toHaveLength(7);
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
    await click('Copier le message');
    expect(copy.mock.calls[0][0]).toContain(prompt);
    expect(copy.mock.calls[0][0]).toContain('Au café');
    expect(copy.mock.calls[0][0]).not.toContain('parfum');
    await click('Revenir au type libre');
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

test('un portrait et les réglages cochés suivent la copie sans effacer la consigne libre', async () => {
  draft.reset();
  Object.assign(draft.d, { transcript: 'Une clé', changes: 'Au café' });
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const click = async (label) => {
    const button = [...target.querySelectorAll('button')].find((b) => !b.closest('dialog') && b.textContent.trim() === label);
    expect(button, label).toBeTruthy();
    button.click();
    await tick();
  };
  try {
    await click('Verre');
    await click('Gros retournement final');
    await click('Version courte · 18 s');
    expect(draft.d.options).toContain('courte');
    await click('Version longue · 90 à 110 s');
    expect(draft.d.options).not.toContain('courte');
    await click('Copier le message pour ChatGPT');
    const text = copy.mock.calls[0][0];
    expect(text).toContain('verre soufflé');
    expect(text).toContain('révélation finale');
    expect(text).toContain('90 à 110 secondes');
    expect(text).not.toContain('même cliffhanger');
    expect(text).toContain('Au café');
    expect(save).toHaveBeenCalledTimes(4);
    await click('Tout décocher');
    expect(draft.firstMessage()).toContain('même cliffhanger');
    expect(draft.firstMessage()).not.toContain('révélation finale');
    expect(draft.firstMessage()).toContain('verre soufflé');
    expect(draft.d.changes).toBe('Au café');
  } finally {
    await unmount(app);
    vi.restoreAllMocks();
    draft.reset();
  }
});

test('le choix du concept remplace la validation du scénario et disparaît après le découpage', async () => {
  draft.reset();
  draft.d.transcript = 'Une clé';
  const save = vi.spyOn(draft, 'save').mockResolvedValue();
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  const button = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
  try {
    expect(button('Adaptation fidèle').getAttribute('aria-pressed')).toBe('true');
    button('Réinventer le concept').click();
    await tick();
    expect(save).toHaveBeenCalled();
    expect(button('Demander trois concepts à ChatGPT')).toBeTruthy();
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

test('avant envoi le résumé rappelle la durée choisie et la présence d’une instruction libre', async () => {
  draft.reset();
  draft.d.transcript = 'Une clé';
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    const link = target.querySelector('a[href="#adaptOptions"]');
    expect(link.textContent).toContain('Ton et durée');
    draft.d.options = ['longue'];
    draft.d.changes = 'Au café';
    await tick();
    expect(link.textContent).toContain('90 à 110 s');
    expect(link.nextElementSibling.textContent).toContain('Au café');
    expect(target.querySelector('#adaptOptions')).toBeTruthy();
  } finally {
    await unmount(app);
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
  const target = document.createElement('div');
  const app = mount(CreateView, { target, props: { ondone: vi.fn(), onimport: vi.fn() } });
  try {
    const click = (text) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === text).click();
    click('Partir d’une idée');
    await tick();
    expect(target.querySelector('#cUrl,#cTr')).toBeNull();
    expect(target.querySelector('#askAdaptation').disabled).toBe(true);
    const idea = target.querySelector('textarea#sourcePanel');
    idea.value = 'Un match truqué';
    idea.dispatchEvent(new Event('input'));
    await tick();
    expect(target.querySelector('#askAdaptation').disabled).toBe(false);
    expect(draft.firstMessage()).toContain('Un match truqué');
  } finally {
    await unmount(app);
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
