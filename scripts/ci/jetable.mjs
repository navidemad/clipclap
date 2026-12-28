import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function vivant(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

/* Dossier temporaire au nom de son processus. Une suite tuée ne passe pas par son nettoyage et laissait jusqu’à 3 Go :
   la suivante retire les dossiers de même usage dont le processus n’existe plus. */
export function dossierJetable(usage, racine = tmpdir()) {
  const motif = new RegExp(`^${usage}-(\\d+)-\\w{6}$`);
  for (const nom of readdirSync(racine)) {
    const pid = Number(motif.exec(nom)?.[1]);
    if (pid && !vivant(pid)) rmSync(join(racine, nom), { recursive: true, force: true, maxRetries: 5 });
  }
  return mkdtempSync(join(racine, `${usage}-${process.pid}-`));
}

// Un paquet qualifié pèse 330 Mo et chaque commit en produit un : seul le dernier sert encore à une installation manuelle.
export function garderSeul(dossier, nom) {
  for (const autre of readdirSync(dossier)) if (autre !== nom) rmSync(join(dossier, autre), { recursive: true, force: true });
}
