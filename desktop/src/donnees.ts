// Dossier des données de l'app (projets, médias originaux, réglages, outils IA, journal).
// Avant ClipClap, l'app s'appelait « Studio local » et rangeait tout dans « Studio local app » :
// au premier lancement, ce dossier est renommé pour que l'utilisateur retrouve ses projets.
import { existsSync, readdirSync, renameSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';

export const DOSSIER_DONNEES = 'ClipClap';
export const ANCIEN_DOSSIER = 'Studio local app';

/**
 * Rend le dossier à utiliser sous `base` (Application Support ou LOCALAPPDATA). Un ancien dossier est renommé
 * s'il n'y a pas encore de nouveau dossier. Si le renommage échoue (fichier verrouillé sous Windows par une
 * ancienne app encore ouverte), l'ancien dossier sert encore pour ce lancement : mieux vaut un nom périmé
 * que des projets introuvables.
 */
export function dossierDonnees(base: string, renommer: (de: string, vers: string) => void = renameSync) {
  const nouveau = join(base, DOSSIER_DONNEES);
  const ancien = join(base, ANCIEN_DOSSIER);
  if (!existsSync(ancien)) return nouveau;
  // Sous Mac, « ClipClap » est aussi le dossier par défaut d'Electron : un dossier vide créé trop tôt
  // ne doit pas faire croire que la migration a déjà eu lieu.
  if (existsSync(nouveau) && readdirSync(nouveau).length) return nouveau;
  try {
    if (existsSync(nouveau)) rmdirSync(nouveau);
    renommer(ancien, nouveau);
    return nouveau;
  } catch {
    return ancien;
  }
}
