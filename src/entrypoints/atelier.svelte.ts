// Ce contexte Chromium du moteur est indépendant de la fenêtre. Il possède le DOM nécessaire
// aux raccords, au contrôle des médias, à la lecture des packages et au dessin de la miniature.
import { attendreEcritures, openDB } from '@/lib/db';
import { activity, toastState } from '@/lib/feedback.svelte';
import { production } from '@/lib/production.svelte';
import { loadSettings } from '@/lib/settings.svelte';

async function travailler(atelier: NonNullable<Window['atelier']>) {
  let arret = false;
  atelier.interruption((immediat) => {
    arret = true;
    if (immediat) void production.stopAll();
    else production.pauseAfter();
  });
  const ordre = await atelier.debut();
  const { projet } = ordre;
  await openDB();
  await loadSettings();
  if (!('reprises' in ordre)) await production.loadOutDir();
  await production.open(projet);
  if (production.pkg?.id !== projet) throw new Error('Film indisponible');
  const nettoyer = $effect.root(() => {
    $effect(() => {
      // Le menu du bureau affiche la première vidéo encore active. La fenêtre les suit toutes.
      const actifs = Object.values(production.progress);
      const [gpt, autreImage] = actifs.filter((s) => !s.id.startsWith('vid:'));
      const [grok, ...autresVideos] = actifs.filter((s) => s.id.startsWith('vid:'));
      void atelier
        .progres($state.snapshot({ gpt, autreImage, grok, autresVideos, recu: production.recu, brouillon: production.brouillon }))
        .catch(() => {});
    });
  });
  try {
    if ('reprises' in ordre) {
      for (const r of ordre.reprises) {
        if (arret) break;
        await production.collectOne(r.tache, r);
      }
    } else if (!arret) {
      const { action, prix } = ordre;
      if ('etape' in action) await production.runStep(action.etape, prix, action.deuxImages, action.anticiper);
      else if (action.recuperer) await production.collectOne(action.tache);
      else await production.runOne(action.tache, prix);
    }
    await attendreEcritures();
    const dernier = activity.entries[0];
    const erreur = Boolean(dernier?.error || production.jobs.some((j) => production.awaitingResult(j) || production.st(j).st === 'err'));
    const message = arret ? 'Production arrêtée.' : toastState.text || dernier?.text || 'Vérifie le résultat du film.';
    await atelier.fin(message, erreur);
  } finally {
    nettoyer();
  }
}
const atelier = window.atelier;
if (atelier)
  void travailler(atelier).catch(() =>
    atelier.fin('Production interrompue. Vérifie les résultats avant de relancer.', true).catch(() => {}),
  );
