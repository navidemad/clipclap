// Lecture d’une vidéo TikTok publique par la liaison locale, sans onglet ni script de contenu.
// Aucune donnée du navigateur n’est utilisée : la session TikTok est anonyme et jetable.

const NAVIGATEUR = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const MAX_VIDEO = 150 * 1024 * 1024;
const MAX_PISTE = 2_000_000;
const DONNEES = ['__UNIVERSAL_DATA_FOR_REHYDRATION__', 'SIGI_STATE', '__NEXT_DATA__'];

export class ErreurTikTok extends Error {}

function adresse(url, hotes) {
  if (typeof url !== 'string' || !URL.canParse(url)) return false;
  const u = new URL(url);
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && hotes.test(u.hostname);
}
// La page elle-même : www, m, vm ou vt.tiktok.com, y compris après une redirection.
export const lienTikTok = (url) => adresse(url, /(^|\.)tiktok\.com$/);
// Vidéos et sous-titres : seulement les serveurs de TikTok, jamais une adresse arbitraire lue dans la page.
export const fichierTikTok = (url) => adresse(url, /(^|\.)(tiktok|tiktokcdn(-eu|-us)?|tiktokv|ibyteimg)\.com$/);

export function donnees(html) {
  for (const id of DONNEES) {
    const m = new RegExp(`<script[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html);
    if (!m) continue;
    try {
      const d = JSON.parse(m[1]);
      const detail = d.__DEFAULT_SCOPE__?.['webapp.video-detail'];
      const item =
        detail?.itemInfo?.itemStruct || (d.ItemModule && Object.values(d.ItemModule)[0]) || d.props?.pageProps?.itemInfo?.itemStruct;
      if (item) return { item };
      if (detail?.statusCode) return { refus: detail.statusCode };
    } catch {}
  }
  return {};
}

export function videos(video = {}) {
  const versions = (video.bitrateInfo ?? []).map(({ PlayAddr: a, Bitrate, Format }) => ({
    // Avec des pistes séparées, DASH peut ne contenir que l’image. Garder ces versions en secours.
    complet: video.bitrateAudioInfo?.length && Format === 'mp4' ? 1 : 0,
    pixels: (a?.Width || 0) * (a?.Height || 0),
    debit: Bitrate || 0,
    urls: a?.UrlList ?? [],
  }));
  if (video.playAddr) versions.push({ complet: 0, pixels: (video.width || 0) * (video.height || 0), debit: 0, urls: [video.playAddr] });
  versions.sort((a, b) => b.complet - a.complet || b.pixels - a.pixels || b.debit - a.debit);
  // Préférer les flux de lecture. L’adresse de téléchargement peut contenir un filigrane.
  return [...new Set([...versions.flatMap((v) => v.urls), video.downloadAddr].filter(fichierTikTok))];
}

export function pistes(video = {}) {
  const francais = (lang) => Number(/^fr/i.test(lang));
  return (video.subtitleInfos ?? [])
    .map((s) => ({ lang: String(s.LanguageCodeName || s.LanguageID || ''), url: s.Url }))
    .filter((s) => fichierTikTok(s.url))
    .sort((a, b) => francais(b.lang) - francais(a.lang));
}

// Le serveur vidéo refuse la lecture sans les témoins posés par la page (tt_chain_token).
function bocal() {
  const temoins = new Map();
  return {
    garder(reponse) {
      for (const ligne of reponse.headers.getSetCookie?.() ?? []) {
        const [paire] = ligne.split(';');
        const i = paire.indexOf('=');
        if (i > 0) temoins.set(paire.slice(0, i).trim(), paire.slice(i + 1).trim());
      }
    },
    pour(url) {
      if (!/(^|\.)tiktok\.com$/.test(new URL(url).hostname) || !temoins.size) return {};
      return { cookie: [...temoins].map(([k, v]) => `${k}=${v}`).join('; ') };
    },
  };
}

const enTetes = (extra) => ({ 'user-agent': NAVIGATEUR, 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8', ...extra });
const delai = (signal, ms) => AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, ms))].filter(Boolean));

async function page(url, jar, signal, fetcher) {
  let cible = url;
  for (let saut = 0; saut < 5; saut++) {
    const r = await fetcher(cible, {
      headers: enTetes({ accept: 'text/html', ...jar.pour(cible) }),
      redirect: 'manual',
      signal: delai(signal, 30000),
    });
    jar.garder(r);
    const suite = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!suite) {
      if (!r.ok) throw new ErreurTikTok(`TikTok a refusé la page (${r.status}). Réessaie plus tard ou dépose le MP4.`);
      return r.text();
    }
    cible = new URL(suite, cible).href;
    if (!lienTikTok(cible)) throw new ErreurTikTok('Ce lien ne mène pas à une vidéo TikTok. Copie le lien depuis TikTok.');
  }
  throw new ErreurTikTok('TikTok redirige sans fin. Copie le lien complet de la vidéo.');
}

async function fichier(url, jar, signal, ms, max, fetcher) {
  try {
    const r = await fetcher(url, {
      headers: enTetes({ referer: 'https://www.tiktok.com/', ...jar.pour(url) }),
      signal: delai(signal, ms),
    });
    if (!r.ok || r.headers.get('content-type')?.includes('text/html')) return;
    if (Number(r.headers.get('content-length')) > max) return;
    const data = Buffer.from(await r.arrayBuffer());
    return data.length && data.length <= max ? data : undefined;
  } catch (e) {
    if (signal?.aborted) throw e;
  }
}

/**
 * Lit la page, les sous-titres et la première vidéo lisible à partir de la version `essai`.
 * Le Studio redemande la version suivante si son lecteur ne décode pas celle reçue (codec, fichier coupé).
 * Avec `texte`, s’arrête après la description et les sous-titres : aucune vidéo n’est téléchargée.
 */
export async function lireTikTok(url, { essai = 0, texte = false, signal, fetch: fetcher = globalThis.fetch } = {}) {
  if (!lienTikTok(url)) throw new ErreurTikTok('Colle un lien TikTok (https://www.tiktok.com/@…/video/…).');
  const jar = bocal();
  const { item, refus } = donnees(await page(url, jar, signal, fetcher));
  if (!item)
    throw new ErreurTikTok(
      refus
        ? 'Vidéo privée, supprimée ou réservée à certains pays. Enregistre-la depuis TikTok et dépose le MP4.'
        : 'TikTok n’a pas fourni la vidéo. Réessaie plus tard ou dépose le MP4.',
    );
  const v = item.video ?? {};
  // Le son attribué par TikTok peut être une création originale. Ne jamais transmettre son URL de lecture.
  const musique = item.music;
  const titre = typeof musique?.title === 'string' ? musique.title.trim().slice(0, 120) : '';
  const artiste = typeof musique?.authorName === 'string' ? musique.authorName.trim().slice(0, 80) : '';
  const id = typeof musique?.id === 'string' || Number.isSafeInteger(musique?.id) ? String(musique.id) : '';
  const info = {
    ...(titre && { son: { titre, artiste, id: /^\d{1,22}$/.test(id) ? id : '' } }),
    desc: String(item.desc ?? ''),
    author: String(item.author?.uniqueId ?? (typeof item.author === 'string' ? item.author : '')),
    duration: Number(v.duration) || 0,
  };
  // Les pistes et la vidéo partagent les témoins, mais aucun téléchargement ne dépend de l’autre.
  const [subs, video] = await Promise.all([
    essai ? [] : sousTitres(v, jar, signal, fetcher),
    texte ? undefined : premiereVideo(v, essai, jar, signal, fetcher),
  ]);
  return { info, subs, ...(video && { video }) };
}

async function sousTitres(v, jar, signal, fetcher) {
  const subs = [];

  const fin = Date.now() + 15000;
  for (const { lang, url: piste } of pistes(v)) {
    const reste = fin - Date.now();
    if (reste <= 0 || subs.length >= 3) break;
    const data = await fichier(piste, jar, signal, Math.min(reste, 5000), MAX_PISTE, fetcher);
    if (data) subs.push({ lang, text: data.toString('utf8') });
  }
  return subs;
}

async function premiereVideo(v, essai, jar, signal, fetcher) {
  const liste = videos(v);
  const fin = Date.now() + 90000;
  for (let i = essai; i < liste.length; i++) {
    const reste = fin - Date.now();
    if (reste <= 0) break;
    const data = await fichier(liste[i], jar, signal, Math.min(reste, 45000), MAX_VIDEO, fetcher);
    // Une page d’erreur ou un fichier tronqué n’est pas une vidéo : passer au miroir suivant.
    if (data && data.length >= 24 && data.toString('ascii', 4, 8) === 'ftyp') return { index: i, total: liste.length, data };
  }
}
