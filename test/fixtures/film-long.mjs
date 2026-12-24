// Même montage de douze scènes pour la plaquette et le parcours de sélection hors champ.
export function filmLong(film) {
  const shot = film.slice(film.indexOf('## SCÈNE 3'),film.indexOf('## 🖼️ MINIATURE'));
  const extra = Array.from({length:9},(_,i)=>shot.replace('SCÈNE 3',`SCÈNE ${i+4}`).replace('La Vérité',`Le souvenir ${i+1}`));
  return film.replace('La Robe Volée','La Robe Volée en douze scènes').replace('~22 secondes','~112 secondes')
    .replace('3 — 2 × 6 s · 1 × 10 s','12 — 2 × 6 s · 10 × 10 s').replace(shot,shot+extra.join(''));
}
