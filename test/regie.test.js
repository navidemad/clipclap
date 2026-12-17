import { expect, test } from 'vitest';
import { characterStyle } from '../src/lib/characterStyles';
import { briefRegie, regieValide } from '../src/lib/regie';

const role = (nom, styleId) => ({ nom, styleId, accent: '', debit: '' });
test('deux univers sont attribués séparément sans révéler les identifiants du catalogue', () => {
  const roles = [role('Lina', 'fruits-humanoides'), role('Le juge', 'humains-comedie')];
  expect(regieValide({ roles })).toBe(true);
  const brief = briefRegie({ roles });
  const choix = JSON.parse(brief.split('\n').at(-1));
  for (const [i, r] of roles.entries()) {
    expect(choix.roles[i].nom).toBe(r.nom);
    expect(choix.roles[i].univers).toContain(characterStyle(r.styleId).text);
    expect(brief).not.toContain(r.styleId);
  }
  expect(briefRegie()).toBe('');
});
test('deux consignes pour le même rôle ou un univers inconnu rendraient le choix ambigu', () => {
  expect(regieValide({ roles: [role(' Lina ', 'fruits-humanoides'), role('lina', 'humains-comedie')] })).toBe(false);
  expect(regieValide({ roles: [role('Lina', 'absent')] })).toBe(false);
});
test('la lumière du film traverse tous les plans sans effacer le style du rôle ni la caméra', () => {
  const regie = { roles: [role('Lina', 'fruits-humanoides')], camera: 'Stable', ambiance: 'Nuit urbaine' };
  expect(regieValide(regie)).toBe(true);
  expect(regieValide({ ...regie, ambiance: 'introuvable' })).toBe(false);
  const brief = briefRegie(regie);
  expect(brief).toContain('néons');
  expect(brief).toContain('Stable');
  expect(brief).toContain(characterStyle('fruits-humanoides').text);
  expect(briefRegie({ roles: [] })).not.toContain('néons');
});
