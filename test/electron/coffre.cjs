// Chargé par Electron avant l’app (`-r`) : au redémarrage, elle relit la clé Higgsfield aussitôt, avant que Playwright
// ait la main. Posé après le lancement, ce faux coffre arrivait parfois trop tard et la vidéo payée ne revenait pas.
const { safeStorage } = require('electron');
safeStorage.encryptStringAsync = async (texte) => Buffer.from(texte);
safeStorage.decryptStringAsync = async (octets) => ({ result: octets.toString() });
