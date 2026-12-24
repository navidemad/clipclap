import { describe, expect, test } from 'vitest';
import { sanitizeClaudeProposal } from '../src/lib/formatters/claudeProposal';
import { cleanTitle, deNom, filmDuration, filmInfo, renderMd, sentenceStart } from '../src/lib/text';

test('les noms des planches gardent leurs accents et la bonne élision', () => {
  expect(deNom('Inès')).toBe('d’Inès');
  expect(deNom('Maëlle')).toBe('de Maëlle');
  expect(deNom('Éloïse')).toBe('d’Éloïse');
  expect(deNom('Hélène')).toBe('d’Hélène');
  expect(deNom('Haricot')).toBe('de Haricot');
  expect(deNom('Œillet')).toBe('d’Œillet');
});

// Une scène de 6 s annoncée « Reçue : 4,27 s » faisait croire à une vidéo tronquée, avec des sous-titres finissant après elle.
test('la durée reçue reste celle des vidéos entières, même quand le film en coupe les blancs', () => {
  expect(filmDuration(6, 6.04, 1, 1, 4.27)).toBe('Durée prévue : 6 s · Reçue : 6,04 s · Dans le film : 4,27 s');
  expect(filmDuration(6, 6.04, 1, 1, 6.04)).toBe('Durée prévue : 6 s · Reçue : 6,04 s');
  expect(filmDuration(6, 6, 0, 1)).toBe('Durée prévue : 6 s');
});

test('la majuscule du résumé respecte les guillemets, les sigles et la ponctuation du scénario', () => {
  expect(sentenceStart('« écoute Inès et son IA ! »')).toBe('« Écoute Inès et son IA ! »');
  expect(sentenceStart('Maëlle ouvre la porte…')).toBe('Maëlle ouvre la porte…');
  expect(sentenceStart('2 amies se retrouvent.')).toBe('2 amies se retrouvent.');
  expect(sentenceStart('')).toBe('');
});

describe('titre tiré de la description TikTok', () => {
  // La description sert de titre de page et de nom de projet : emoji et hashtags y font du bruit
  test('sans hashtags, mentions ni emoji', () => {
    expect(cleanTitle('Elle découvre qui a volé sa robe le jour J 😱 #mariage #drama @amie')).toBe(
      'Elle découvre qui a volé sa robe le jour J',
    );
  });
  test('coupé au mot, avec points de suspension', () => {
    const t = cleanTitle('Une très longue description qui raconte toute la vidéo de bout en bout sans jamais finir vraiment');
    expect(t.length).toBeLessThanOrEqual(61);
    expect(t.endsWith('…')).toBe(true);
    expect(t).not.toMatch(/\s…$/);
  });
  test("une description faite seulement de hashtags laisse la place à l'auteur", () => {
    expect(cleanTitle('#fyp #pourtoi', 'https://www.tiktok.com/@compte/video/1', 'compte')).toBe('Vidéo de @compte');
    expect(cleanTitle('', '', '')).toBe('');
  });
});

describe('réponse de Claude mise en forme', () => {
  test('listes, titres et gras deviennent du HTML', () => {
    const h = renderMd('## Déroulé\n1. La robe disparue\n2. Le témoin\n\n**Hook** : la housse vide');
    expect(h).toContain('<h3>Déroulé</h3>');
    expect(h).toContain('<ol><li>La robe disparue</li><li>Le témoin</li></ol>');
    expect(h).toContain('<strong>Hook</strong>');
  });
  test('aucune balise venue du texte ne passe : la page du studio a accès aux API Chrome', () => {
    const h = renderMd('<img src=x onerror=alert(1)> et <script>alert(2)</script>\n- <b>gras</b>');
    expect(h).not.toMatch(/<img|<script|<b>/);
    expect(h).toContain('&lt;script&gt;');
  });
});

test('la relecture explique les métadonnées du film sans réécrire les répliques ni les titres', () => {
  expect(filmInfo('Parties : STANDALONE')).toBe('Film en une seule partie');
  expect(filmInfo('Moteur : Trahison')).toBe('Thème du film · Trahison');
  expect(filmInfo('Elle dit STANDALONE')).toBe('Elle dit STANDALONE');
});

test('le titre ne finit pas sur une barre après retrait des hashtags', () => {
  expect(cleanTitle('Épisode | Parte 14 | #viral')).toBe('Épisode | Parte 14');
});
test('les séparateurs et citations ne laissent pas de ponctuation Markdown dans la lecture', () => {
  expect(renderMd('---\n> Bonjour <script>')).toBe('<p>Bonjour &lt;script&gt;</p>');
});

test('la proposition ne réclame plus une validation déjà donnée', () => {
  expect(
    sanitizeClaudeProposal('Fin\n> En attente de ta validation de l’adaptation avant la génération du package de production complet.'),
  ).toBe('Fin');
});
