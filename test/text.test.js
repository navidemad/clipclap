import { describe, expect, test } from 'vitest';
import { cleanTitle, filmInfo, renderMd } from '../src/lib/text';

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
