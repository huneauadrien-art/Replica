import { describe, expect, it } from 'vitest';
import { bilanCuves, bilanMateriel, carburantCsv, compteurActuel, controlerCarburant, cuveBasse, dateValide, echeances, ID_BROUILLON, niveauCuve, prixDuPlein } from '../carburant';
import { DONNEES_VIDES, type Carburant, type Donnees, type Entretien, type Materiel } from '../types';

const tracteur: Materiel = { id: 't', nom: 'Tracteur', type: 'tracteur', compteur: 'h', compteurInitial: 90 };
const c = (id: string, type: Carburant['type'], date: string, litres: number, x: Partial<Carburant> = {}): Carburant => ({
  id, type, date, litres, cuveId: 'q', ...(type === 'plein' ? { materielId: 't' } : {}), ...x,
});
const base = (carburant: Carburant[], entretiens: Entretien[] = []): Donnees => ({
  ...DONNEES_VIDES, materiels: [tracteur], cuves: [{ id: 'q', nom: 'Cuve', capaciteL: 2000, seuilL: 300 }], carburant, entretiens,
});
const JOUR = '2026-06-30';

describe('cuve', () => {
  it('livraisons moins pleins ; un plein en station ne touche pas la cuve', () => {
    const d = base([c('b', 'plein', '2026-02-01', 100), c('a', 'livraison', '2026-01-01', 1000), c('s', 'plein', '2026-02-02', 50, { cuveId: undefined })]);
    expect(niveauCuve(d, 'q')).toBe(900);
    expect(niveauCuve(d, 'q', 'b')).toBe(1000);
  });

  it('la jauge remplace le niveau calculé ; une saisie antérieure tardive ne le change pas', () => {
    const l = [c('a', 'livraison', '2026-01-01', 1000), c('j', 'jauge', '2026-03-01', 700, { heure: '08:00' }), c('p', 'plein', '2026-03-01', 420, { heure: '09:00' })];
    expect(niveauCuve(base(l), 'q')).toBe(280);
    expect(cuveBasse(base(l), base(l).cuves[0])).toBe(true);
    expect(niveauCuve(base([...l, c('tard', 'plein', '2026-02-10', 60)]), 'q')).toBe(280);
  });

  it('à la même minute, suit l’ordre de saisie', () => {
    const x = { heure: '08:00' };
    const d = base([c('m2', 'livraison', '2026-01-01', 1000, x), c('m1', 'jauge', '2026-01-01', 500, x)]);
    expect(niveauCuve(d, 'q')).toBe(1500);
    expect(controlerCarburant(d, c(ID_BROUILLON, 'plein', '2026-01-01', 1600, x), JOUR)[0].message).toContain('manquerait 100 L');
  });

  it('prend le prix de la dernière livraison avant le plein', () => {
    const d = base([c('l1', 'livraison', '2026-01-01', 1000, { prixL: 0.9 }), c('l2', 'livraison', '2026-04-01', 1000, { prixL: 1.1 }), c('l3', 'livraison', '2026-05-01', 10)]);
    expect(prixDuPlein(d, c('p', 'plein', '2026-02-01', 1))).toBe(0.9);
    expect(prixDuPlein(d, c('p', 'plein', '2026-06-01', 1))).toBe(1.1);
    expect(prixDuPlein(d, c('p', 'plein', '2025-06-01', 1))).toBe(0.9);
    expect(prixDuPlein(d, c('p', 'plein', '2026-06-01', 1, { cuveId: undefined, prixL: 1.6 }))).toBe(1.6);
  });

  it('contrôle la saisie', () => {
    const d = base([c('a', 'livraison', '2026-01-01', 1000), c('p1', 'plein', '2026-02-01', 100, { compteur: 120 }), c('p2', 'plein', '2026-04-01', 100, { compteur: 150 })]);
    const m = (x: Carburant) => controlerCarburant(d, x, JOUR).map((a) => a.message).join('|');
    expect(m(c('n', 'plein', '2026-05-01', 60, { compteur: 160 }))).toBe('');
    expect(m(c('n', 'plein', '2026-05-01', 900))).toContain('manquerait 100 L');
    expect(m(c('n', 'plein', '2026-05-01', 10, { compteur: 140 }))).toContain('plus bas');
    expect(m(c('n', 'plein', '2026-03-01', 10, { compteur: 155 }))).toContain('plus haut');
    expect(m(c('p2', 'plein', '2026-04-01', 100, { compteur: 125 }))).toBe(''); // correction de sa propre saisie
    expect(m(c('n', 'livraison', '2026-05-01', 1500))).toContain('capacité');
    expect(m(c('n', 'livraison', '2027-05-01', 15))).toContain('futur');
    expect(controlerCarburant(d, c('n', 'plein', '2026-02-30', 0, { materielId: undefined }), JOUR).filter((a) => a.niveau === 'bloquant')).toHaveLength(3);
    expect(controlerCarburant(d, c('n', 'jauge', '2026-06-01', 0), JOUR)).toEqual([]);
    expect(dateValide('2026-02-29')).toBe(false);
  });
});

describe('matériel', () => {
  const d = base(
    [
      c('l', 'livraison', '2025-01-01', 2000, { prixL: 1 }),
      c('p0', 'plein', '2025-12-01', 80, { compteur: 100 }),
      c('p1', 'plein', '2026-02-01', 60, { compteur: 110 }),
      c('p2', 'plein', '2026-03-01', 20), // compteur oublié : ses litres comptent quand même
      c('p3', 'plein', '2026-04-01', 40, { compteur: 120 }),
      c('p4', 'plein', '2026-05-01', 30), // après le dernier relevé : pas dans la consommation
    ],
    [{ id: 'e', materielId: 't', date: '2026-03-15', libelle: 'Vidange', compteur: 115, coutHT: 200, prochainCompteur: 130 }],
  );

  it('fait le bilan de l’année et la consommation entre deux compteurs', () => {
    expect(bilanMateriel(d, tracteur, 2026)).toMatchObject({ litres: 150, coutCarburant: 150, litresSansPrix: 0, coutEntretien: 200, usage: 20, conso: 6 });
    expect(bilanMateriel(d, tracteur, 2025).conso).toBeUndefined(); // un seul relevé
    expect(bilanMateriel(d, { ...tracteur, compteur: 'km' }, 2026).conso).toBe(600);
    expect(bilanCuves(d, 2026)).toEqual({ livres: 0, pleinsCuve: 150, pleinsStation: 0 });
    expect(compteurActuel(d, tracteur)).toBe(120);
    expect(compteurActuel(base([]), tracteur)).toBe(90);
  });

  it('calcule les échéances, seul le dernier entretien du même nom compte', () => {
    expect(echeances(d, JOUR)).toMatchObject([{ etat: 'proche', texte: 'dans 10 h' }]);
    const e = (id: string, x: Partial<Entretien>): Entretien => ({ id, materielId: 't', date: '2026-01-01', libelle: 'Vidange', ...x });
    const etats = (...l: Entretien[]) => echeances({ ...d, entretiens: l }, JOUR).map((x) => `${x.etat} ${x.texte}`);
    expect(etats(e('1', { prochainCompteur: 105 }))).toEqual(['depassee dépassé de 15 h']);
    expect(etats(e('1', { prochainCompteur: 105 }), e('2', { date: '2026-06-01', libelle: 'vidange ', prochainCompteur: 620 }))).toEqual(['plus-tard dans 500 h']);
    expect(etats(e('1', { prochainCompteur: 105 }), e('2', { date: '2026-06-01' }))).toEqual([]);
    expect(etats(e('1', { libelle: 'Contrôle', prochaineDate: '2026-07-15' }))).toEqual(['proche avant le 2026-07-15']);
    expect(etats(e('1', { prochaineDate: '2026-06-29' }))).toEqual(['depassee prévu le 2026-06-29']);
  });

  it('exporte un CSV lisible par Excel', () => {
    const l = carburantCsv(d, 2026).split('\r\n');
    expect(l).toHaveLength(6);
    expect(l[1]).toBe('2026-02-01;;Plein;Cuve;Tracteur;60;1;60;110;h;;;');
  });
});
