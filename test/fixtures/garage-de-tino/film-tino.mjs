// Film « Le garage de Tino : Viré », au format `.studio` que l’app restaure : scénario, images et prompts Happy Wan déjà écrits.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const lire = (nom) => readFileSync(join(import.meta.dirname, nom));
const { images, videos, magi } = JSON.parse(lire('film.json'));

/** Prompts, durées et octets de chaque scène, dans l’ordre du film. */
export const scenes = Object.keys(videos).map((n) => ({
  n: Number(n),
  duree: videos[n].duree,
  prompt: magi[n].texte,
  image: lire(images[`scene:${n}`].fichier),
  video: lire(videos[n].fichier),
}));

/** La vidéo de la scène dont l’image de départ a été envoyée. Une image inconnue reçoit la vidéo de même durée la plus proche. */
export function videoDe({ duree, images: [depart] }) {
  const proche = () => scenes.toSorted((a, b) => Math.abs(a.duree - duree) - Math.abs(b.duree - duree))[0];
  return (scenes.find(({ image }) => depart?.equals(image)) ?? proche()).video;
}

/** `prompts` remplace ceux de certaines scènes, par numéro. */
export function ecrireFilmTino(chemin, prompts = {}) {
  const fichiers = Object.entries(images).map(([key, { fichier, at }]) => ({ key, at, octets: lire(fichier) }));
  const entete = Buffer.from(
    JSON.stringify({
      version: 1,
      html: lire('scenario.html').toString(),
      magi: { ...magi, ...prompts },
      items: fichiers.map(({ key, at, octets }) => ({ key, type: 'image/webp', size: octets.length, at })),
    }),
  );
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(entete.length);
  writeFileSync(chemin, Buffer.concat([taille, entete, ...fichiers.map((f) => f.octets)]));
}
