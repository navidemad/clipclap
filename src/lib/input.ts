// Les deux pages vivent aussi longtemps que leur document. En capture, le clavier
// coupe le mouvement avant qu’un raccourci ou Échap ne modifie l’interface.
window.addEventListener('keydown', () => document.documentElement.removeAttribute('data-pointer'), true);
window.addEventListener('pointerdown', () => document.documentElement.toggleAttribute('data-pointer', true), true);
