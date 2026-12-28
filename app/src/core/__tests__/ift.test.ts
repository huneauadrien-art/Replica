import { describe, expect, it } from 'vitest';
import { iftCampagne, iftCsv, iftDuTraitement, totalIft } from '../ift';
import type { Donnees } from '../types';
import { DONNEES_VIDES } from '../types';

const d = (): Donnees => ({
  ...DONNEES_VIDES,
  factures: [],
  mouvements: [],
  parcelles: [
    { id: 'v1', nom: 'Les Graves', surfaceHa: 2, culture: 'Vigne', contour: [] },
    { id: 'v2', nom: 'Le Haut', surfaceHa: 1, culture: 'Vigne', contour: [] },
    { id: 'b1', nom: 'Grand champ', surfaceHa: 10, culture: 'Céréales', contour: [] },
    { id: 'j1', nom: 'Jachère', surfaceHa: 3, culture: 'Jachère', contour: [] },
  ],
  produits: [
    { id: 'cuivre', nom: 'Bouillie bordelaise', unite: 'kg', doseMaxHa: 4, famille: 'fongicide' },
    { id: 'soufre', nom: 'Soufre', unite: 'kg', doseMaxHa: 10, famille: 'fongicide', biocontrole: true },
    { id: 'glypho', nom: 'Désherbant', unite: 'L', doseMaxHa: 6, doseRefHa: 4, famille: 'herbicide' },
    { id: 'mouillant', nom: 'Mouillant', unite: 'L', famille: 'adjuvant' },
    { id: 'inconnu', nom: 'Produit sans dose', unite: 'L' },
  ],
  traitements: [
    // Les deux vignes en entier, demi-dose de cuivre + soufre + mouillant.
    { id: 't1', date: '2026-05-10', operateur: 'A', parcelles: [{ parcelleId: 'v1', surfaceHa: 2 }, { parcelleId: 'v2', surfaceHa: 1 }], produits: [{ produitId: 'cuivre', doseHa: 2 }, { produitId: 'soufre', doseHa: 5 }, { produitId: 'mouillant', doseHa: 0.1 }] },
    // Désherbage sous le rang : la moitié de la surface de v1, dose de référence 4 L.
    { id: 't2', date: '2026-04-01', operateur: 'A', parcelles: [{ parcelleId: 'v1', surfaceHa: 1 }], produits: [{ produitId: 'glypho', doseHa: 4 }] },
    // Produit sans dose de référence : compte 1 par passage.
    { id: 't3', date: '2026-06-01', operateur: 'A', parcelles: [{ parcelleId: 'b1', surfaceHa: 10 }], produits: [{ produitId: 'inconnu', doseHa: 1 }] },
    // Autre année : ignoré.
    { id: 't4', date: '2025-06-01', operateur: 'A', parcelles: [{ parcelleId: 'v2', surfaceHa: 1 }], produits: [{ produitId: 'cuivre', doseHa: 4 }] },
  ],
});

describe('IFT', () => {
  it('calcule par parcelle et par culture', () => {
    const { cultures, aCompleter } = iftCampagne(d(), 2026);
    expect(cultures.map((c) => c.culture)).toEqual(['Céréales', 'Vigne']);
    const vigne = cultures.find((c) => c.culture === 'Vigne')!;
    const v1 = vigne.parcelles.find((x) => x.parcelle.id === 'v1')!;
    expect(v1.ift.horsHerbicide).toBeCloseTo(0.5);
    expect(v1.ift.herbicide).toBeCloseTo(0.5); // pleine dose sur la moitié de la parcelle
    expect(v1.ift.biocontrole).toBeCloseTo(0.5);
    expect(v1.passages).toBe(2);
    // Vigne : (2 ha × 1 + 1 ha × 0,5) / 3 ha
    expect(totalIft(vigne.ift)).toBeCloseTo(2.5 / 3);
    expect(vigne.ift.biocontrole).toBeCloseTo(0.5);
    const cereales = cultures.find((c) => c.culture === 'Céréales')!;
    expect(totalIft(cereales.ift)).toBeCloseTo(1);
    // La jachère non traitée n'apparaît pas.
    expect(aCompleter.map((x) => [x.produit.id, x.sansDose, x.sansFamille])).toEqual([['inconnu', true, true]]);
  });

  it('IFT d’un traitement et export', () => {
    const x = d();
    expect(iftDuTraitement(x, x.traitements[0].produits)).toEqual({ herbicide: 0, horsHerbicide: 0.5, biocontrole: 0.5 });
    const csv = iftCsv(iftCampagne(x, 2026).cultures, 2026);
    expect(csv).toContain('2026;Vigne;TOUTES;3,00;;0,83;0,50;0,33;0,50');
    expect(csv).toContain('2026;Vigne;"Les Graves";2,00;2;1,00;0,50;0,50;0,50');
  });
});
