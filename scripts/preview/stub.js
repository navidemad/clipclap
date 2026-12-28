// Un relevé de démonstration, recalculé à chaque lecture pour rester récent.
// Premières répliques de démonstration, dans la langue de la chaîne, pour les mêmes vidéos que les légendes.
const ACCROCHES = [
  '¡Esta guerra se acaba hoy, aunque tenga que aplastar a todos!',
  'Abricot, pourquoi tu caches cette lettre dans ton tiroir ?',
  'You really thought I wouldn’t come to your wedding?',
];
const LEGENDES = [
  'La guerra de las frutas — final #frutas #drama',
  'La pêche découvre le secret de l’abricot (partie 2) #trahison #fruits',
  'Strawberry gets revenge at the wedding 🍓 #trahison #wedding',
  'La guerra de las frutas — parte 4',
  'El limón que vendió a su familia',
  'The banana who lied to everyone',
  'Le kiwi et la mangue : le mariage secret',
];
function radarDemo() {
  const date = new Date(Math.floor(Date.now() / 60000) * 60000 - 40 * 60000);
  const il = (h) => new Date(date.getTime() - h * 3600000).toISOString();
  const profiles = {
    rayitoi: 'ES-MX',
    'drama.primeur': 'FR',
    cricvic: 'EN',
    frutihistor1: 'ES-US',
    fruitystories36: 'EN',
    sapocrazer: 'PT-BR',
    videosia4d: 'PT',
    'angry.meal': 'RO',
    'cine.fruit': 'FR',
    histoir2fruits: 'FR',
    fruitstoryone: 'FR',
    frutiventuras8: 'DE',
  };
  // [chaîne, âge en heures, vues, vues au relevé précédent (4 h avant), j’aime, partages]
  const lignes = [
    ['rayitoi', 65, 6100000, 5900000, 233300, 7485],
    ['drama.primeur', 8, 205200, 63000, 10200, 226],
    ['cricvic', 23, 495600, 365700, 11500, 319],
    ['rayitoi', 46, 1900000, 1800000, 109900, 1276],
    ['frutihistor1', 32, 686700, 609000, 37100, 2409],
    ['fruitystories36', 21, 369500, 294600, 58700, 553],
    ['drama.primeur', 22, 283000, 234900, 43600, 565],
    ['fruitystories36', 6, 33900, 16700, 948, 22],
    ['sapocrazer', 28, 61800, 47900, 14600, 975],
    ['rayitoi', 19, 109700, 96600, 5503, 118],
    ['videosia4d', 27, 209100, 197100, 52900, 1036],
    ['angry.meal', 27, 28400, 17900, 719, 65],
    ['fruitstoryone', 900, 68900, 68900, 7300, 151],
    ['cine.fruit', 1, 9390, null, 238, 52],
    ['histoir2fruits', 2, 5753, null, 299, 6],
    ['frutiventuras8', 530, 1775, 1775, 85, 4],
  ];
  for (let i = 0; i < 26; i++) {
    const auteurs = Object.keys(profiles);
    const vues = 4000 + ((i * 7919) % 90000);
    lignes.push([
      auteurs[i % auteurs.length],
      10 + ((i * 13) % 60),
      vues,
      Math.round(vues * (0.8 + ((i * 37) % 15) / 100)),
      Math.round(vues / 18),
      Math.round(vues / 900),
    ]);
  }
  const rows = lignes.map(([auteur, age, vues, avant, likes, partages], i) => ({
    auteur,
    video: String(7580000000000000000n + BigInt(i * 7919)),
    publication: il(age),
    releve: date.toISOString(),
    vues,
    likes,
    partages,
    ...(avant !== null && age > 4 && { avant, depuis: il(4) }),
    ...(i < LEGENDES.length && { legende: LEGENDES[i], duree: 40 + ((i * 37) % 140), commentaires: Math.round(likes / 25) }),
    ...(i < ACCROCHES.length && { accroche: ACCROCHES[i] }),
  }));
  return { date: date.toISOString(), profiles, rows };
}

// Trois semaines de vidéos sorties du relevé, assez pour connaître l'habitude de chaque chaîne et comparer des thèmes.
const THEMES = ['#trahison', '#mariage', '#ecole', '#bebe', '#cuisine'];
function archiveDemo() {
  const { date, profiles, rows } = radarDemo();
  const fin = Date.parse(date);
  const series = {};
  const base = (auteur) => {
    const v = rows.filter((x) => x.auteur === auteur).map((x) => x.vues);
    return v.sort((a, b) => a - b)[v.length >> 1];
  };
  const anciennes = Object.keys(profiles).flatMap((auteur, a) =>
    Array.from({ length: 9 }, (_, i) => {
      const theme = (a + i) % THEMES.length;
      const publication = fin - (52 + i * 46 + a) * 3600000;
      const video = String(7570000000000000000n + BigInt((a * 9 + i) * 7919));
      // La trahison marche mieux que l'habitude, la cuisine moins bien, chez toutes les chaînes.
      const vues = base(auteur) * [2.4, 1.3, 1, 0.9, 0.5][theme] * (0.85 + ((i * 37) % 30) / 100);
      const points = [4, 8, 12, 16, 20, 24, 32, 40, 48].map((h) => [publication + h * 3600000, Math.round(vues * (h / 48) ** 0.5)]);
      series[video] = points;
      return {
        auteur,
        video,
        publication: new Date(publication).toISOString(),
        releve: new Date(points.at(-1)[0]).toISOString(),
        vues: points.at(-1)[1],
        likes: Math.round(vues / 15),
        partages: Math.round(vues / 800),
        avant: points.at(-2)[1],
        depuis: new Date(points.at(-2)[0]).toISOString(),
        legende: `Épisode du soir ${THEMES[theme]} #fruits`,
        duree: 25 + (((a * 9 + i) * 41) % 130),
      };
    }),
  );
  return { archive: { profiles, rows: [...rows, ...anciennes] }, series };
}

// Six relevés fictifs par vidéo, à partir de son point actuel, pour dessiner les courbes.
const suivies = new Set();
const analysesDemo = new Map();
const lecturesDemo = new Map();
// Trois séries de démonstration sur les premières vidéos du relevé, et une partie 1 seule. ?series=aucune montre la recherche à lancer.
const SERIES = [
  [0, 'La guerre des fruits', 5, 'Deux familles de fruits s’affrontent une dernière fois pour le verger.', ['sombre']],
  [3, 'La guerre des fruits', 4, 'La reine Papaye trahit son camp la veille de la bataille.', []],
  [9, 'La guerre des fruits', 3, 'Un espion découvre le plan de la famille Citron.', []],
  [1, 'Le secret de l’abricot', 2, 'La pêche trouve une lettre qu’Abricot cachait depuis leur mariage.', []],
  [6, 'Le secret de l’abricot', 1, 'Abricot reçoit une lettre et refuse de dire de qui elle vient.', []],
  [5, 'La banane menteuse', null, 'Une banane ment à tout son village pour garder un trésor.', []],
  [7, 'La banane menteuse', null, 'Le village découvre le mensonge et enferme la banane.', []],
  [2, 'La revanche de Fraise', 1, 'Fraise interrompt le mariage de celui qui l’a abandonnée.', ['cru']],
];
if (new URLSearchParams(location.search).get('series') !== 'aucune') {
  const { rows } = radarDemo();
  for (const [i, serie, episode, resume, avertissements] of SERIES)
    lecturesDemo.set(rows[i].video, {
      date: Date.now(),
      lecture: { resume, concept: serie.toLowerCase(), genre: 'fruits', avertissements, accroche: '', episode, serie },
    });
}
const textesDemo = {};
// Visite précédente il y a 6 h ; une vidéo sur trois est arrivée depuis.
let visiteDemo = Date.now() - 6 * 3600000;
function historiqueDemo(ids) {
  const { rows } = radarDemo();
  const series = Object.fromEntries(Object.entries(archiveDemo().series).filter(([v]) => ids.includes(v)));
  for (const x of rows.filter((r) => ids.includes(r.video))) {
    const fin = Date.parse(x.releve);
    const debut = x.avant ?? x.vues;
    // Une vidéo sur deux accélère (gains plus faibles avant), l'autre retombe après son départ.
    const gain = x.vues - debut;
    const f = Number(x.video.slice(-1)) % 2 ? 0.6 : 1.4;
    let v = x.vues;
    const points = [[fin, v]];
    for (let k = 1; k < 6; k++) {
      v = Math.max(0, Math.round(v - gain * f ** (k - 1)));
      points.unshift([fin - k * 4 * 3600000, v]);
    }
    series[x.video] = points.filter(([t]) => t >= Date.parse(x.publication));
  }
  return series;
}

// Les réglages de l'aperçu restent en mémoire, sans accès au bureau.
(() => {
  const store = {};
  window.studio = {
    radar: {
      lire: async () => radarDemo(),
      oublier: async () => {},
      historique: async (ids) => historiqueDemo(ids),
      archive: async () => archiveDemo().archive,
      suivies: async () => [...suivies],
      suivre: async (video, oui) => (oui ? suivies.add(video) : suivies.delete(video)),
      analyses: async (ids) => Object.fromEntries([...analysesDemo].filter(([v]) => ids.includes(v))),
      garderAnalyse: async (video, analyse) => {
        const gardee = { date: Date.now(), analyse };
        analysesDemo.set(video, gardee);
        return gardee;
      },
      textes: async (ids) => Object.fromEntries(ids.filter((id) => textesDemo[id]).map((id) => [id, textesDemo[id]])),
      garderTextes: async (textes) => void Object.assign(textesDemo, textes),
      visiter: async () => {
        const precedente = visiteDemo;
        visiteDemo = Date.now();
        return precedente;
      },
      apparitions: async (ids) => Object.fromEntries(ids.map((id, i) => [id, Date.now() - (i % 3 === 0 ? 1 : 30) * 3600000])),
      lectures: async (ids) => Object.fromEntries([...lecturesDemo].filter(([v]) => ids.includes(v))),
      garderLectures: async (lectures) =>
        Object.fromEntries(
          Object.entries(lectures).map(([video, lecture]) => {
            const gardee = { date: Date.now(), lecture };
            lecturesDemo.set(video, gardee);
            return [video, gardee];
          }),
        ),
    },
    stockage: {
      lire: async (k) => {
        const o = {};
        for (const x of [].concat(k ?? Object.keys(store))) if (Object.hasOwn(store, x)) o[x] = store[x];
        return o;
      },
      ecrire: async (o) => Object.assign(store, o),
      retirer: async (k) => {
        for (const x of [].concat(k)) delete store[x];
      },
    },
    // La clé de démonstration « refusee » montre le message d'erreur. Aucun appel ne sort de la page.
    higgsfield: (() => {
      let cle = false;
      return {
        etat: async () => ({ cle }),
        enregistrer: async (id) => {
          if (id === 'refusee')
            throw new Error('Higgsfield refuse cette clé. Vérifie-la dans la console Higgsfield, puis colle-la en entier.');
          cle = true;
        },
        oublier: async () => {
          cle = false;
        },
        estimer: async (secondes, modele, definition) => {
          if (!cle) return { message: 'Ajoute ta clé Higgsfield dans Comptes.', code: 'cle_absente' };
          return { usd: secondes * (modele === 'magi' ? 0.08 : definition === '480p' ? 0.05 : 0.1) };
        },
        // ?couts=reels joue le relevé avec une promotion de 55 %. Sinon, il n'est pas encore publié.
        couts: async (_projet, lignes) =>
          lignes.map((l) => (new URLSearchParams(location.search).get('couts') === 'reels' ? l.usd * 0.45 : null)),
      };
    })(),
    // ?dreamina=relie ouvre un compte avec 5 000 crédits, ?dreamina=court avec 100, ?dreamina=offre un abonnement qui n’ouvre pas Seedance.
    dreamina: (() => {
      const choix = new URLSearchParams(location.search).get('dreamina');
      const credits = choix === 'court' ? 100 : 5000;
      let relie = !!choix;
      const reponse = (r) => {
        if (!relie) return { message: 'Relie ton compte Dreamina dans Comptes, puis réessaie.', code: 'connexion' };
        if (choix === 'offre')
          return {
            message: 'Ton offre Dreamina n’ouvre pas Seedance à ClipClap. Vérifie ton abonnement sur Dreamina.',
            code: 'abonnement',
          };
        return r;
      };
      return {
        connecter: async () => {
          await new Promise((ok) => setTimeout(ok, 1500));
          relie = true;
          return reponse({ credits });
        },
        oublier: async () => {
          relie = false;
        },
        compte: async () => reponse({ credits }),
        estimer: async (secondes, definition) => reponse({ credits: secondes * (definition === '480p' ? 17 : 37) }),
        journal: async () => (choix ? ['[2026-12-28 21:00:00.000] [info]  Dreamina · auth account · ok · 0,4 s'] : []),
      };
    })(),
    // ?tiktok=releve ouvre un compte suivi, ?tiktok=debut un premier relevé, ?tiktok=coupe un accès retiré. Le secret « refusee » montre l’erreur.
    compteTikTok: (() => {
      const choix = new URLSearchParams(location.search).get('tiktok');
      const jour = 24 * 3600 * 1000;
      const titres = [
        'Le garage de Tino, épisode 3 : la clé de 12',
        'La pêche découvre le secret de l’abricot',
        'Un citron vend sa famille',
        '',
      ];
      const videos = Array.from({ length: 64 }, (_, i) => ({
        id: String(7400000000000000000n - BigInt(i)),
        titre: titres[i % titres.length],
        lien: i % 9 === 4 ? undefined : 'https://www.tiktok.com/@demo',
        creee: Date.now() - (i * 1.5 + 0.4) * jour,
        duree: 45 + ((i * 17) % 60),
        vues: i === 0 ? 312 : 900 + ((i * 7919) % 24000),
        likes: 40 + ((i * 613) % 2100),
        commentaires: (i * 31) % 140,
        partages: i === 2 ? null : (i * 47) % 260,
      }));
      const releve = { le: Date.now() - 12 * 60000, nom: 'Le garage de Tino', abonnes: 3482, videos };
      // Des écarts posés à la main : l'aperçu montre chaque verdict sans refaire le calcul du bureau.
      const face = (valeur, habitude, ecart = 'normal') => ({ valeur, habitude, ecart });
      const exemples = [
        { jours: 1, comparees: 30, mesures: {}, attente: 'age' },
        {
          jours: 2,
          comparees: 30,
          mesures: { vues: face(2100, 6400, 'bas'), likes: face(92.4, 61, 'haut'), partages: face(4.2, 4.6) },
        },
        {
          jours: 3,
          comparees: 30,
          mesures: { vues: face(18400, 7200, 'haut'), likes: face(64, 61), commentaires: face(9.1, 4.8, 'haut'), partages: face(5, 4.6) },
        },
        { jours: 5, comparees: 30, mesures: { vues: face(6100, 7900), likes: face(33, 61, 'bas'), partages: face(1.2, 4.6, 'bas') } },
        { jours: 7, comparees: 30, mesures: { vues: face(8600, 8300), likes: face(58, 61), commentaires: face(4.4, 4.8) } },
      ];
      const analyses = Object.fromEntries(
        videos.map(({ id }, i) => [
          id,
          choix === 'debut'
            ? { jours: 2, comparees: 2, mesures: {}, attente: i ? 'videos' : 'age' }
            : exemples[i ? 1 + ((i - 1) % (exemples.length - 1)) : 0],
        ]),
      );
      const suivi = {
        releve,
        bilan:
          choix === 'debut'
            ? { analyses, vues30: { vues: 41250, complet: false }, taux: null }
            : { analyses, vues30: { vues: 128400, complet: true }, taux: { valeur: 6.4, depuis: Date.now() - 30 * jour } },
      };
      let etat = { cle: !!choix, connecte: !!choix && choix !== 'coupe', ...(choix && suivi) };
      let refuser;
      return {
        etat: async () => etat,
        connecter: async (_cle, secret) => {
          if (secret === 'refusee')
            throw new Error(
              'TikTok refuse cette clé. Recopie la « Client key » et le « Client secret » de ta sandbox, puis reconnecte ton compte.',
            );
          await new Promise((ok, non) => {
            refuser = non;
            setTimeout(ok, 4000);
          });
          etat = { cle: true, connecte: true, ...suivi };
          return etat;
        },
        annuler: async () => refuser?.(new Error('Connexion annulée.')),
        relever: async () => etat,
        oublier: async () => {
          etat = { cle: false, connecte: false };
          return { revoque: true };
        },
      };
    })(),
    notifier: async () => {},
    // ?telephone=erreur montre l’échec, ?telephone=expire un code périmé, ?telephone=complet un film avec sa description et sa musique. L’adresse ne mène nulle part.
    telephone: {
      ouvrir: async () => {
        const etat = new URLSearchParams(location.search).get('telephone');
        if (etat === 'erreur')
          return { erreur: 'Aucun réseau local trouvé. Connecte cet ordinateur au même Wi-Fi que ton téléphone, puis réessaie.' };
        return {
          adresse: 'http://192.168.1.24:52011/exemple-sans-serveur/',
          expire: Date.now() + (etat === 'expire' ? 0 : 30 * 60000),
          miniature: true,
          texte: etat === 'complet',
          ...(etat === 'complet' && {
            musique: { titre: 'GLORY — Ogryzek', lien: 'https://www.tiktok.com/search?q=GLORY%20Ogryzek' },
          }),
        };
      },
      fermer: async () => {},
    },
    // ?maj=prete (ou a-jour, erreur, bloquee…) montre la version, en bas de la barre latérale, dans cet état.
    miseAJour: (() => {
      const etat = new URLSearchParams(location.search).get('maj');
      if (!etat) return undefined;
      const demo = {
        actuelle: '0.6.2',
        etat,
        version: '0.7.0',
        verifiee: Date.now(),
        raison: 'Une génération est en cours.',
        message: 'Glisse ClipClap dans le dossier Applications, puis rouvre-le : la mise à jour se fera ensuite.',
      };
      return {
        etat: async () => demo,
        verifier: async () => ({ ...demo, etat: 'a-jour', verifiee: Date.now() }),
        installer: async () => {},
        ecouter: () => () => {},
      };
    })(),
    // ?outils=prets (ou installation, erreur) joue l'app de bureau : l'accueil demande alors de relier les comptes.
    // « Connecter » relie le compte pour de faux, « Vérifier » rend ensuite un compte prêt.
    ...(() => {
      const etat = new URLSearchParams(location.search).get('outils');
      if (!etat) return {};
      const relies = new Set();
      const agents = { 'codex-text': 'codex', 'codex-write': 'codex' };
      const dans = (h) => new Date(Date.now() + h * 3600000).toISOString();
      const quotas = {
        claude: [
          { utilise: 1.8, heures: 5, fin: dans(3) },
          { utilise: 56.9, heures: 168, fin: dans(40) },
        ],
        'codex-text': [{ utilise: 5, heures: 168, fin: dans(120) }],
        grok: [{ utilise: 94, heures: 168, fin: dans(20) }],
      };
      return {
        outils: { etat: async () => ({ etat, progression: 57, message: 'Réseau absent' }), ecouter: () => {} },
        comptes: { connecter: async (agent) => void relies.add(agent) },
        liaison: {
          demander: ({ agent }, rappel) => {
            const relie = relies.has(agents[agent] ?? agent);
            setTimeout(
              () => rappel({ message: relie ? { done: true, quota: quotas[agent] } : { error: 'Connexion requise', code: 'connexion' } }),
              400,
            );
            return () => {};
          },
        },
      };
    })(),
    // ?dossier=absent joue un film dont rien n’est encore enregistré.
    dossier: {
      actuel: async () => null,
      choisir: async () => null,
      oublier: async () => {},
      verifier: async () => true,
      ouvrir: async () => {},
      montrer: async () => new URLSearchParams(location.search).get('dossier') !== 'absent',
    },
    telechargements: {
      ouvrir: async () => {
        throw new Error('Ouvre ClipClap pour enregistrer ce fichier.');
      },
    },
  };
})();
