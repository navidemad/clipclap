// Faux Higgsfield pour les essais : mêmes adresses et mêmes réponses que l’API d’Happy Wan, sans compte ni dépense.
// Il ne contient aucun appel vers l’extérieur : aucune erreur de réglage ne peut le transformer en vidéo payante.
import { createServer } from 'node:http';

/** Seule clé acceptée. Une vraie clé collée par erreur est refusée au lieu d’être utilisée. */
export const CLE_ESSAI = 'essai:essai';
const MODELE = '/alibaba/happy-wan/reference-to-video';
const TARIFS = { '480p': 0.05, '720p': 0.1, '1080p': 0.2 };
const FINALES = ['completed', 'nsfw', 'failed', 'canceled'];
// Phrase réelle du 23 décembre 2026.
const decrire = (tarifs) =>
  `USD per second by resolution: ${Object.entries(tarifs)
    .map(([r, usd]) => `${r} $${usd.toFixed(2)}`)
    .join('; ')}. Price = (total measured input video seconds + output seconds) × rate. Output seconds equal the requested duration.`;

/**
 * @param {{ video: (demande: { prompt: string, duree: number, definition: string, images: Buffer[] }) => Buffer, journal?: (ligne: string, facture: { videos: number, usd: number }) => void }} options
 */
export async function fauxHiggsfield({ video, journal = () => {} }) {
  /** Images déposées, par adresse publique. */
  const depots = new Map();
  /** Demandes acceptées, par clé d’idempotence. */
  const demandes = new Map();
  const pannes = [];
  let base = '';
  const faux = {
    /**
     * Étape renvoyée à chaque question sur une demande. La dernière se répète, jusqu’à ce que l’essai change la liste.
     * Une fonction choisit la liste selon la demande.
     * @type {string[] | ((demande: { prompt: string }) => string[])}
     */
    etapes: ['queued', 'in_progress', 'completed'],
    tarifs: { ...TARIFS },
    /** Part du prix retirée à la facture, comme la promotion de Noël 2026. Le tarif annoncé, lui, ne la mentionne pas. */
    remise: 0,
    /** Vidéos du même compte faites hors de l’app : `{ le, usd }`. Le relevé les mélange aux autres. */
    ailleurs: [],
    appels: [],
    /** Demandes mal formées, avec leur raison. Un essai qui réussit n’en laisse aucune. */
    refus: [],
    get adresse() {
      return base;
    },
    get demandes() {
      return [...demandes.values()];
    },
    /** Ce que le compte aurait payé. Un échec ou un contenu refusé n’est pas facturé. */
    get facture() {
      const payees = faux.demandes.filter((d) => !['nsfw', 'failed', 'canceled'].includes(d.fin));
      return { videos: payees.length, usd: Math.round(payees.reduce((t, d) => t + d.usd, 0) * 100) / 100 };
    },
    /**
     * Prochaine panne d’une route : `tarif`, `depot`, `envoi`, `suivi` ou `video`.
     * `couper` ferme la connexion avant de traiter la demande, `perdre` après : elle est alors facturée sans réponse.
     * @param {string} route
     * @param {'couper' | 'perdre' | [number, unknown]} effet
     */
    panne(route, effet) {
      pannes.push({ route, effet });
    },
    async fermer() {
      serveur.closeAllConnections();
      await new Promise((ok) => serveur.close(ok));
    },
  };

  const refuser = (raison, statut = 422) => {
    faux.refus.push(raison);
    return [statut, { detail: raison }];
  };
  const defaut = (c) => {
    if (typeof c.prompt !== 'string' || !c.prompt.trim()) return 'prompt absent';
    if (!Number.isInteger(c.duration) || c.duration < 2 || c.duration > 45) return `durée ${c.duration}`;
    if (!(c.resolution in faux.tarifs)) return `définition ${c.resolution}`;
    if (c.aspect_ratio !== '9:16') return `format ${c.aspect_ratio}`;
    if (typeof c.generate_audio !== 'boolean') return 'son non précisé';
  };
  const defautImages = ({ prompt, image_urls: images }) => {
    if (!Array.isArray(images) || !images.length || images.length > 50) return 'images absentes ou trop nombreuses';
    const perdue = images.find((adresse) => !depots.get(adresse)?.octets);
    if (perdue) return `image jamais déposée : ${perdue}`;
    const citee = [...prompt.matchAll(/@Image(\d+)/g)].find((m) => +m[1] < 1 || +m[1] > images.length);
    if (citee) return `${citee[0]} sans image`;
  };

  const routes = {
    tarif(_req, corps) {
      const raison = defaut(corps) ?? (corps.image_urls && defautImages(corps));
      return raison ? refuser(raison) : [200, { type: 'description', pricing_description: decrire(faux.tarifs) }];
    },
    depot(req, corps) {
      if (req.method === 'POST') {
        const n = depots.size + 1;
        depots.set(`${base}/public/${n}`, { type: corps.content_type });
        return [
          200,
          { public_url: `${base}/public/${n}`, upload_url: `${base}/depot/${n}`, upload_headers: { 'Content-Type': corps.content_type } },
        ];
      }
      const place = depots.get(`${base}/public/${req.url.split('/').pop()}`);
      // L’adresse est signée pour ce type, et la clé du compte n’a rien à faire chez l’hébergeur des images.
      if (!place || req.headers['content-type'] !== place.type || !corps.length) return refuser('dépôt non conforme', 403);
      if (req.headers.authorization) return refuser('clé envoyée à l’hébergeur des images', 403);
      place.octets = corps;
      return [200, {}];
    },
    envoi(req, corps) {
      const id = req.headers['idempotency-key'];
      if (!id) return refuser('clé d’idempotence absente');
      const texte = JSON.stringify(corps);
      const connue = demandes.get(id);
      if (connue && connue.texte !== texte) return refuser('même demande avec un autre contenu', 409);
      if (!connue) {
        const raison = defaut(corps) ?? defautImages(corps);
        if (raison) return refuser(raison);
        const { prompt, duration: duree, resolution: definition } = corps;
        const images = corps.image_urls.map((adresse) => depots.get(adresse).octets);
        demandes.set(id, { id, texte, prompt, duree, definition, images, usd: duree * faux.tarifs[definition], suivis: 0, le: Date.now() });
      }
      return [200, { request_id: id, status: 'queued', status_url: `${base}/requests/${id}/status` }];
    },
    suivi(req) {
      const demande = demandes.get(req.url.split('/')[2]);
      if (!demande) return refuser('demande inconnue', 404);
      const etapes = typeof faux.etapes === 'function' ? faux.etapes(demande) : faux.etapes;
      const status = demande.fin ?? etapes[Math.min(demande.suivis++, etapes.length - 1)];
      if (FINALES.includes(status)) demande.fin = status;
      return [
        200,
        { request_id: demande.id, status, ...(status === 'completed' && { video: { url: `${base}/videos/${demande.id}.mp4` } }) },
      ];
    },
    // Réponse réelle du 27 décembre 2026 : heures vides omises, dates sans fuseau, nombres en texte, aucun détail par vidéo.
    releve(req) {
      const { start, end, timeframe } = Object.fromEntries(new URL(req.url, base).searchParams);
      if (timeframe !== 'hour' || !(Date.parse(end) > Date.parse(start))) return refuser('période du relevé');
      const heures = new Map();
      for (const { le, usd } of [...faux.demandes.filter((d) => d.fin === 'completed'), ...faux.ailleurs]) {
        if (le < Date.parse(start) || le >= Date.parse(end)) continue;
        const heure = `${new Date(le).toISOString().slice(0, 13)}:00:00`;
        const { n, cout } = heures.get(heure) ?? { n: 0, cout: 0 };
        heures.set(heure, { n: n + 1, cout: cout + usd * (1 - faux.remise) });
      }
      const time_series = [...heures].map(([bucket, { n, cout }]) => ({
        bucket,
        results: [
          {
            model: MODELE.slice(1),
            unit: 'generation',
            quantity: String(n),
            unit_price: (cout / n).toFixed(4),
            cost: cout.toFixed(4),
            currency: 'USD',
            auth_method: null,
          },
        ],
      }));
      return [200, { time_series, total: time_series.length, page: 1, limit: 100 }];
    },
    video(req) {
      const demande = demandes.get(req.url.split('/')[2].replace('.mp4', ''));
      return demande?.fin === 'completed' ? [200, video(demande)] : refuser('vidéo pas encore prête', 404);
    },
  };
  const trouver = ({ method, url }) => {
    if (method === 'POST' && /^\/estimate\/alibaba\/happy-wan\/(text|reference)-to-video$/.test(url)) return 'tarif';
    if ((method === 'POST' && url === '/files/generate-upload-url') || (method === 'PUT' && /^\/depot\/\d+$/.test(url))) return 'depot';
    if (method === 'POST' && url === MODELE) return 'envoi';
    if (method === 'GET' && url.startsWith('/models/usage?')) return 'releve';
    if (method === 'GET' && /^\/requests\/[\w-]+\/status$/.test(url)) return 'suivi';
    if (method === 'GET' && /^\/videos\/[\w-]+\.mp4$/.test(url)) return 'video';
  };

  const serveur = createServer(async (req, res) => {
    const morceaux = [];
    for await (const m of req) morceaux.push(m);
    const recu = Buffer.concat(morceaux);
    const route = trouver(req);
    faux.appels.push(`${req.method} ${req.url}`);
    const repondre = () => {
      if (!route) return refuser(`adresse inconnue : ${req.method} ${req.url}`, 404);
      // Les fichiers passent par des adresses publiques ou signées. Tout le reste demande la clé.
      const ouverte = route === 'video' || req.method === 'PUT';
      if (!ouverte && req.headers.authorization !== `Key ${CLE_ESSAI}`) return [401, { detail: 'Invalid credentials' }];
      const json = req.method === 'POST' && JSON.parse(recu.toString());
      return routes[route](req, json || recu);
    };
    const i = pannes.findIndex((p) => p.route === route);
    const effet = i < 0 ? undefined : pannes.splice(i, 1)[0].effet;
    const noter = (suite) => journal(`${req.method} ${req.url} → ${suite}`, faux.facture);
    if (effet === 'couper') {
      noter('connexion coupée avant la demande');
      return req.socket.destroy();
    }
    const [statut, valeur] = Array.isArray(effet) ? effet : repondre();
    if (effet === 'perdre') {
      noter('demande traitée, réponse perdue');
      return req.socket.destroy();
    }
    noter(valeur.status ? `${statut} ${valeur.status}` : (valeur.detail ?? statut));
    const fichier = Buffer.isBuffer(valeur);
    res.writeHead(statut, { 'content-type': fichier ? 'video/mp4' : 'application/json' });
    res.end(fichier ? valeur : JSON.stringify(valeur));
  });
  // Cette machine seulement : le faux service n’est jamais visible sur le réseau.
  await new Promise((ok, non) => serveur.once('error', non).listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${serveur.address().port}`;
  return faux;
}
