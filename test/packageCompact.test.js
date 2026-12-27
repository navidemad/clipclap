import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { fixture, parse, read } from './load';

const guide = read('src/public/metaprompt.txt');
const compact = fixture('compact');
const developper = (texte, source = guide) => parse.developperPackage(texte, source);

test('les deux suffixes historiques de Tino restent identiques à l’octet près, même avec un guide Windows', () => {
  const tino = read('test/fixtures/garage-de-tino/scenario.html');
  const complet = developper(compact, guide.replaceAll('\n', '\r\n'));
  const empreinte = (texte) => createHash('sha256').update(texte).digest('hex');
  const [, fiche, , image] = complet.split('\n```\n');
  const style = fiche.slice(fiche.indexOf('… ') + 2);
  const cadrage = image.slice(image.indexOf('>. ') + 3);
  expect(empreinte(style)).toBe('3bd71e5a691c021c68e789c12009fe77ca8f746367579417fe861a8bc2dd24ba');
  expect(empreinte(cadrage)).toBe('28803fb0c9220029acd544019d8ba0f89288c898973f1a9a9aeb638598428378');
  expect(tino.split(style)).toHaveLength(5);
  expect(tino.split(cadrage)).toHaveLength(10);
  expect(complet).toBe(compact.replace('[[FICHE]]', style).replace('[[IMAGE]]', cadrage));
  const windows = compact.replaceAll('\n', '\r\n');
  expect(developper(windows)).toBe(complet.replaceAll('\n', '\r\n'));
  expect(parse.previewPackage(complet)).toMatchObject({ ok: true, complete: true });
  for (const original of [complet, fixture('conforme'), tino]) expect(developper(original, '') === original).toBe(true);
});

test('un marqueur brut ne peut pas être importé comme prompt prêt à envoyer', () => {
  for (const texte of [compact, parse.mdToHtml(compact)]) expect(parse.previewPackage(texte).ok).toBe(false);
});

test('aucune invention si le guide est incomplet ou ambigu', () => {
  for (const source of ['', guide + guide, guide.replace('**VERROU DE CADRAGE**', 'autre titre')])
    expect(() => developper(compact, source)).toThrow(/consignes/);
});

test('aucun raccourci hors du bon bloc, en double, tronqué ou sans description', () => {
  const complet = developper(compact);
  for (const erreur of [
    compact.replace('[[IMAGE]]', '[[FICHE]]'),
    compact.replace('[[IMAGE]]', ''),
    compact.replace('[[IMAGE]]', '[[IMAGE]] fin'),
    compact.replace('[[IMAGE]]', '[[IMAGE]] [[IMAGE]]'),
    compact.replace('[[IMAGE]]', '[[IMAG'),
    compact.replace('[[IMAGE]]', '[[SCENE]]'),
    compact.replace('Une litchi âgée en gilet crème… ', ''),
    compact.replace('PROMPT IMAGE', 'Version'),
    compact.replace('LULU — Litchi, voisine, 74 ans, femme', 'MINIATURE'),
    compact.replace("C'est ouvert", '[[IMAGE]]'),
    compact.slice(0, compact.indexOf('[[IMAGE]]') + 9),
    complet.replace('\n```\n\n## SCÈNE', ' [[FICHE]]\n```\n\n## SCÈNE'),
  ])
    expect(() => developper(erreur)).toThrow(/compact/);
});
