import { describe, expect, it } from 'vitest';
import { sanitizeClaudeProposal } from './claudeProposal';

describe('sanitizeClaudeProposal', () => {
  it('retourne une chaîne vide pour une entrée vide', () => {
    expect(sanitizeClaudeProposal('')).toBe('');
    expect(sanitizeClaudeProposal('   \n\n  ')).toBe('');
  });

  it("supprime le préfixe 'Claude responded:', les artefacts de pensée et les titres dupliqués", () => {
    const raw = [
      'Claude responded: 🎬 Résumé de la vidéo source (6 s)',
      'Conception de la scène comique, avec la clé dans la poche',
      '≣',
      'Conception de la scène comique, avec la clé dans la poche',
      '🎬 Résumé de la vidéo source (6 s)',
      '',
      'La vidéo est une maquette graphique, sans personnage.',
      '0 à 4 s : le carré jaune descend lentement.',
      'Hook : une panique immédiate, la clé a disparu.',
      'Fin : la clé était dans la poche.',
      "🍐 Proposition d'adaptation : « La Clé Dorée »",
    ].join('\n');

    const result = sanitizeClaudeProposal(raw);

    expect(result).not.toContain('Claude responded:');
    expect(result).not.toContain('≣');
    expect(result).not.toContain('Conception de la scène comique');
    expect(result.startsWith('🎬 Résumé de la vidéo source (6 s)')).toBe(true);
    expect(result).toContain('Hook : une panique immédiate, la clé a disparu.');
    expect(result).toContain("🍐 Proposition d'adaptation : « La Clé Dorée »");
  });

  it('préserve intacte une proposition déjà propre', () => {
    const clean = ['🎬 Résumé de la vidéo source (6 s)', '', 'Hook : panique immédiate.', 'Ton : comédie douce.'].join('\n');

    expect(sanitizeClaudeProposal(clean)).toBe(clean);
  });

  it('réduit les lignes vides multiples à un double saut de ligne', () => {
    const raw = 'Ligne 1\n\n\n\n\nLigne 2';
    expect(sanitizeClaudeProposal(raw)).toBe('Ligne 1\n\nLigne 2');
  });
});

it.each([null, undefined])('tolère une réponse absente dans un ancien brouillon (%s)', (raw) => {
  expect(sanitizeClaudeProposal(raw)).toBe('');
});

it('garde les durées, les accents et le ton après les séparateurs et les titres répétés', () => {
  const title = '## Résumé de la vidéo source';
  const scene = '0 à 4 s : la clé disparaît.';
  const raw = [' Claude responded:', '≡', title, '\uE123', '▇ │ ─', '\u0007', title, scene, 'Ton : comédie.', 'Fin : la clé revient.'].join(
    '\r\n',
  );
  expect(sanitizeClaudeProposal(raw)).toBe([title, scene, 'Ton : comédie.', 'Fin : la clé revient.'].join('\n'));
});

it('un dialogue répété après une scène ne doit pas faire disparaître son minutage', () => {
  const line = '« Où est la clé ? »';
  const text = [line, '0 à 4 s : elle regarde autour d’elle.', line].join('\n');
  expect(sanitizeClaudeProposal(text)).toBe(text);
  expect(sanitizeClaudeProposal('Claude responded:🍐 Bonjour')).toBe('🍐 Bonjour');
});
