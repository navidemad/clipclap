import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const baremes = { critique: 40, audit: 20 };
const lire = (fichier) => JSON.parse(readFileSync(fichier, 'utf8'));
const cible = 'src/components/App.svelte';

// Le lanceur prépare les preuves. Claude n’a besoin ni d’un terminal ni d’un droit d’écriture.
function preparer(source) {
  const script = join('.claude', 'skills', 'impeccable', 'scripts', 'impeccable');
  const executer = (...args) =>
    process.platform === 'win32' ? execFileSync('cmd.exe', ['/d', '/c', `${script}.cmd`, ...args]) : execFileSync(script, args);
  writeFileSync(join(source, 'contexte.txt'), executer('context', '--target', cible));
  writeFileSync(join(source, 'detection.json'), executer('detect', '--json', 'src/components'));
}

function consigne(mode, vues) {
  const texte = readFileSync('scripts/plaquette/prompt.md', 'utf8');
  return `/impeccable ${mode} ${cible}\n\n${texte.replace('{{vues}}', vues).replace('{{maximum}}', baremes[mode])}`;
}

export async function fable(mode, prompt) {
  const schema = {
    type: 'object',
    properties: { note: { type: 'integer', minimum: 0, maximum: baremes[mode] }, rapport: { type: 'string', minLength: 1 } },
    required: ['note', 'rapport'],
    additionalProperties: false,
  };
  const outils = ['Read', 'Glob', 'Grep', 'StructuredOutput'];
  if (mode === 'critique') outils.push('Agent');
  const claude = spawn(
    'claude',
    [
      '-p',
      prompt,
      '--model',
      'fable',
      '--effort',
      'high',
      '--setting-sources',
      'project',
      '--no-session-persistence',
      '--strict-mcp-config',
      '--permission-mode',
      'dontAsk',
      '--output-format',
      'stream-json',
      '--verbose',
      '--json-schema',
      JSON.stringify(schema),
      '--tools',
      [...outils, 'Skill'].join(','),
      '--allowedTools',
      ...outils,
      'Skill(impeccable)',
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const sortie = once(claude, 'close');
  const lignes = createInterface({ input: claude.stdout });
  const [resultat, [code, signal]] = await Promise.all([dernierRapport(lignes), sortie]);
  if (code !== 0 || !resultat || resultat.is_error || resultat.subtype !== 'success') {
    throw new Error(`Claude a échoué (${signal ?? code}). ${resultat?.result ?? 'Aucune réponse.'}`);
  }
  const modeles = Object.keys(resultat.modelUsage ?? {});
  const modele = modeles.find((nom) => nom.includes('fable'));
  if (!modele) throw new Error(`Fable non confirmé. Modèles reçus : ${modeles.join(', ')}`);
  return { rapport: resultat.result, ...resultat.structured_output, modele, refus: resultat.refus, captures: resultat.captures };
}

// Claude peut émettre plusieurs résultats quand des évaluations déléguées se terminent.
// Ne pas conserver les événements intermédiaires (outils, sources et images).
export async function dernierRapport(lignes) {
  let dernier;
  let refus = 0;
  const lectures = new Map();
  const captures = new Set();
  for await (const ligne of lignes) {
    if (!ligne.trim()) continue;
    const message = JSON.parse(ligne);
    if ((message.type === 'assistant' || message.type === 'user') && Array.isArray(message.message?.content)) {
      for (const bloc of message.message.content) {
        if (bloc.name === 'Read' && /[\\/]plaquette[\\/].+-(1180|1440)\.png$/.test(bloc.input.file_path))
          lectures.set(bloc.id, basename(bloc.input.file_path));
        if (bloc.type === 'tool_result' && !bloc.is_error && lectures.has(bloc.tool_use_id)) captures.add(lectures.get(bloc.tool_use_id));
      }
    }
    if (message.type !== 'result') continue;
    refus += message.permission_denials?.length ?? 0;
    dernier = { ...message, refus, captures: [...captures].sort() };
  }
  return dernier;
}

export function historique(racine, afficher = false) {
  const tableau = [];
  const lignes = [
    '# Revues de ClipClap',
    '',
    'Écarts par rapport à la revue complète précédente. Un astérisque indique des modifications locales.',
    '',
    '| Date UTC | Plaquette | Vues | Critique /40 | Audit /20 | Détails |',
    '|---|---|---:|---:|---:|---|',
  ];
  let precedente;
  for (const id of readdirSync(racine).sort()) {
    const fichier = join(racine, id, 'resultats.json');
    if (!existsSync(fichier)) continue;
    const revue = lire(fichier);
    const date = revue.date.slice(0, 19).replace('T', ' ');
    const ligne = { 'Date UTC': date, Révision: revue.revision + (revue.modifie ? '*' : ''), Vues: revue.vues };
    const notes = Object.entries(baremes).map(([mode, maximum]) => {
      const colonne = `${mode} /${maximum}`;
      ligne[colonne] = '—';
      const resultat = revue[mode];
      if (!resultat) return '—';
      const delta = precedente ? resultat.note - precedente[mode].note : 0;
      const ecart = precedente ? ` (${delta > 0 ? '+' : ''}${delta})` : '';
      const suffixe = ecart + (resultat.refus ? ' ⚠️' : '');
      ligne[colonne] = resultat.note + suffixe;
      return `[${resultat.note}](${id}/${mode}.md)${suffixe}`;
    });
    tableau.push(ligne);
    const lien = `[${revue.revision}${revue.modifie ? '\\*' : ''}](${id}/Studio.html)`;
    lignes.push(`| ${date} | ${lien} | ${revue.vues} | ${notes.join(' | ')} | [Métadonnées](${id}/resultats.json) |`);
    if (revue.critique && revue.audit) precedente = revue;
  }
  const texte = [...lignes, '', '⚠️ Claude signale des refus d’outils. Vérifier les limites dans le rapport.', ''].join('\n');
  const chemin = join(racine, 'historique.md');
  writeFileSync(chemin, texte);
  if (afficher) {
    if (tableau.length) console.table(tableau);
    else console.log('Aucune revue enregistrée.');
    console.log(`Comparaison dans ${chemin}`);
  }
  return texte;
}

export async function lancer(racine, source, evaluer = fable) {
  const { revision, modifie, version, vues } = lire(join(source, 'manifest.json'));
  const date = new Date().toISOString();
  const dossier = mkdtempSync(join(racine, `${date.replaceAll(':', '-')}-${revision}-`));
  console.log(`Revue dans ${dossier}`);
  for (const nom of ['manifest.json', 'Studio.html', 'REVUE.md', 'contexte.txt', 'detection.json'])
    copyFileSync(join(source, nom), join(dossier, nom));
  const revue = { date, revision, modifie, version, vues: vues.length };
  const echecs = [];
  for (const [mode, maximum] of Object.entries(baremes)) {
    const prompt = consigne(mode, vues.length);
    writeFileSync(join(dossier, `prompt-${mode}.md`), prompt);
    console.log(`Claude Fable · Impeccable ${mode} en cours…`);
    try {
      const { note, rapport, modele, refus, captures } = await evaluer(mode, prompt);
      if (rapport?.trim()) writeFileSync(join(dossier, `${mode}.md`), `${rapport.trim()}\n`);
      if (!Number.isInteger(note) || note < 0 || note > maximum || !rapport?.trim()) {
        throw new Error('Rapport ou note manquante ou invalide.');
      }
      if (!captures.length) throw new Error('Aucune capture individuelle lue. Note exclue de la comparaison.');
      revue[mode] = { note, modele, refus, captures };
      console.log(`${mode} · ${note}/${maximum} · ${captures.length} PNG lus · ${refus} refus d’outils`);
    } catch (erreur) {
      echecs.push(`${mode} : ${erreur.message}`);
      console.error(echecs.at(-1));
    }
    writeFileSync(join(dossier, 'resultats.json'), JSON.stringify({ ...revue, echecs }, null, 2));
    historique(racine, mode === 'audit');
  }
  if (echecs.length) throw new Error(echecs.join('\n'));
  return basename(dossier);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const racine = join(homedir(), '.clipclap', 'revues');
  mkdirSync(racine, { recursive: true, mode: 0o700 });
  if (process.argv[2] === '--historique') historique(racine, true);
  else {
    preparer('.output/plaquette');
    await lancer(racine, '.output/plaquette');
  }
}
