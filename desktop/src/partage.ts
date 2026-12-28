// Envoi d'un film vers le téléphone : un serveur éphémère sur le réseau local, ouvert le temps du QR code.
// Il ne connaît que trois adresses, toutes derrière un secret : la page, le film et la miniature. Aucun chemin ne vient du téléphone.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type NetworkInterfaceInfo, networkInterfaces } from 'node:os';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as FluxWeb } from 'node:stream/web';
import type { LienTelephone, MusiqueEnvoyee } from '../../src/lib/platform/telephone.ts';
import { lireVideo } from './apercu.ts';

export const DUREE = 30 * 60_000;
type Fichier = { fichier: string; taille: number; type: string };
export type Envoi = { titre: string; texte: string; film: Fichier; miniature?: Fichier; musique?: MusiqueEnvoyee };

const PRIVEE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
// VPN, machines virtuelles et conteneurs : le téléphone ne peut pas joindre ces réseaux.
const VIRTUELLE = /vethernet|virtual|vmware|vmnet|vbox|docker|wsl|hyper-v|bridge|tailscale|zerotier|vpn|^(utun|tun|tap|br-|veth)/i;
const WIFI = /wi-?fi|wlan|sans fil|wireless|^en0$/i;

/** Adresse de cet ordinateur sur le réseau de la maison, le Wi-Fi d'abord. */
export function adresseLocale(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces()) {
  return Object.entries(interfaces)
    .filter(([nom]) => !VIRTUELLE.test(nom))
    .sort(([a], [b]) => Number(WIFI.test(b)) - Number(WIFI.test(a)))
    .flatMap(([, adresses]) => adresses ?? [])
    .find((a) => a.family === 'IPv4' && !a.internal && PRIVEE.test(a.address))?.address;
}

const ENTITES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const echapper = (texte: string) => texte.replace(/[&<>"']/g, (c) => ENTITES[c]);

const STYLE = `
*{box-sizing:border-box}
body{margin:0;padding:24px 20px 48px;background:#0a0911;color:#f4f2ff;font:17px/1.5 system-ui,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:480px;margin:auto;display:grid;gap:32px}
section{display:grid;gap:12px}
h1{font-size:22px;margin:0;overflow-wrap:anywhere}
h2{font-size:18px;margin:0}
p{margin:0;color:#c5c0dc}
video,img{display:block;width:60%;margin:auto;border-radius:12px;background:#000}
a,button{display:block;width:100%;padding:14px;border:0;border-radius:12px;background:#c9b8ff;color:#15101f;font:600 17px system-ui,sans-serif;text-align:center;text-decoration:none}
textarea{width:100%;padding:12px;border:1px solid #4a4560;border-radius:12px;background:#15131f;color:inherit;font:16px/1.5 system-ui,sans-serif}
`;
const SCRIPT = `
const texte = document.querySelector('textarea');
document.querySelector('button').onclick = (e) => {
  texte.focus();
  texte.setSelectionRange(0, texte.value.length);
  // Le presse-papiers moderne exige https, absent d'un réseau local.
  e.target.textContent = document.execCommand('copy') ? 'Texte copié' : 'Copie le texte sélectionné';
};
`;

export function page({ titre, texte, miniature, musique }: Omit<Envoi, 'film'>, android: boolean, nonce: string) {
  const film = android
    ? 'La vidéo arrive dans tes téléchargements. TikTok la propose avec tes autres vidéos.'
    : 'Une fois la vidéo téléchargée, ouvre-la depuis les téléchargements de Safari, touche Partager, puis « Enregistrer la vidéo ». Elle rejoint Photos.';
  const image = android
    ? 'Dans TikTok, choisis-la en modifiant la couverture.'
    : 'Garde le doigt sur l’image, puis touche « Enregistrer dans Photos ». Dans TikTok, choisis-la en modifiant la couverture.';
  let n = 1;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${echapper(titre)}</title><style nonce="${nonce}">${STYLE}</style></head><body><main>
<h1>${echapper(titre)}</h1>
<section><h2>${n++}. Le film</h2><video controls playsinline preload="metadata" src="film#t=0.1"></video>
<a href="film" download="film.mp4">Télécharger le film</a><p>${film}</p></section>
${
  // Le titre vient d’une vidéo ou du catalogue : du texte. Le lien est refait par la coquille (`musiqueChoisie`).
  musique
    ? `<section><h2>${n++}. La musique</h2><p>${echapper(musique.titre)}</p>
<a href="${echapper(musique.lien)}" target="_blank" rel="noopener noreferrer">Ouvrir la musique dans TikTok</a><p>Vérifie qu’elle est disponible pour ton compte, puis garde-la très basse sous les voix.</p></section>`
    : ''
}
${
  miniature
    ? `<section><h2>${n++}. La miniature</h2><img src="miniature" alt="Miniature du film">
${android ? `<a href="miniature" download="miniature.${miniature.type.split('/')[1]}">Télécharger la miniature</a>` : ''}<p>${image}</p></section>`
    : ''
}
${
  texte
    ? `<section><h2>${n++}. La description</h2><textarea readonly rows="7" aria-label="Description et hashtags">${echapper(texte)}</textarea>
<button type="button">Copier le texte</button></section><script nonce="${nonce}">${SCRIPT}</script>`
    : ''
}
<section><h2>${n++}. Avant de publier</h2><p>Dans TikTok, ouvre « Plus d’options » et active « Contenu généré par l’IA ».</p></section>
</main></body></html>`;
}

const egal = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function repondre(req: IncomingMessage, res: ServerResponse, envoi: Envoi, hote: string, secret: string) {
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('cache-control', 'no-store');
  const [, recu = '', nom, ...reste] = (req.url ?? '').split('/');
  // L'hôte exact écarte un site ouvert ailleurs qui ferait pointer son nom vers cet ordinateur.
  const permis = req.method === 'GET' && req.headers.host === hote && /^[\w-]+$/.test(recu) && egal(recu, secret) && !reste.length;
  if (permis && nom === '') {
    const nonce = randomBytes(16).toString('base64');
    res.setHeader(
      'content-security-policy',
      `default-src 'none'; img-src 'self'; media-src 'self'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    );
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(page(envoi, /android/i.test(req.headers['user-agent'] ?? ''), nonce));
    return;
  }
  const fichier = permis ? (nom === 'film' ? envoi.film : nom === 'miniature' ? envoi.miniature : undefined) : undefined;
  if (!fichier) {
    res.writeHead(404).end();
    return;
  }
  const reponse = await lireVideo(fichier.fichier, fichier.taille, req.headers.range ?? null, fichier.type);
  res.writeHead(reponse.status, Object.fromEntries(reponse.headers));
  if (reponse.body) await pipeline(Readable.fromWeb(reponse.body as FluxWeb), res);
  else res.end();
}

export class Partage {
  private courant?: { serveur: Server; minuterie: NodeJS.Timeout };
  private demande = 0;
  constructor(
    private readonly preparer: (projet: string) => Promise<Envoi>,
    private readonly adresse: () => string | undefined = adresseLocale,
    private readonly duree = DUREE,
  ) {}

  async ouvrir(projet: string): Promise<LienTelephone | { erreur: string }> {
    this.fermer();
    const demande = this.demande;
    let envoi: Envoi;
    try {
      envoi = await this.preparer(projet);
    } catch {
      return { erreur: 'Film introuvable. Relance le montage, puis réessaie.' };
    }
    const ip = this.adresse();
    if (!ip) return { erreur: 'Aucun réseau local trouvé. Connecte cet ordinateur au même Wi-Fi que ton téléphone, puis réessaie.' };
    const secret = randomBytes(16).toString('base64url');
    let hote = '';
    const serveur = createServer((req, res) => {
      repondre(req, res, envoi, hote, secret).catch(() => {
        if (res.headersSent) res.destroy();
        else res.writeHead(404).end();
      });
    });
    try {
      await new Promise<void>((ok, non) => serveur.once('error', non).listen(0, ip, ok));
    } catch {
      return { erreur: 'Connexion au réseau local impossible. Vérifie ton Wi-Fi, puis réessaie.' };
    }
    // Onglet quitté ou nouvelle demande pendant l'ouverture : ne laisser aucun serveur derrière soi.
    if (demande !== this.demande) {
      serveur.close();
      return { erreur: 'Envoi fermé.' };
    }
    serveur.on('error', () => {});
    hote = `${ip}:${(serveur.address() as AddressInfo).port}`;
    this.courant = { serveur, minuterie: setTimeout(() => this.fermer(), this.duree) };
    return {
      adresse: `http://${hote}/${secret}/`,
      expire: Date.now() + this.duree,
      miniature: !!envoi.miniature,
      texte: !!envoi.texte,
      ...(envoi.musique && { musique: envoi.musique }),
    };
  }

  fermer() {
    this.demande++;
    if (!this.courant) return;
    clearTimeout(this.courant.minuterie);
    this.courant.serveur.close();
    this.courant.serveur.closeAllConnections();
    this.courant = undefined;
  }
}
