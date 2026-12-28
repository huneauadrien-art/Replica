import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { extraireZip } from '../../../serveur/zip';
import { chercherEphy, construireCatalogue, doseParHa, ficheDepuisEphy, heuresRentree, libelleUsage, lireCsv, usagesPour, type UsageEphy } from '../ephy';

// Produits fictifs, mais mêmes colonnes que les fichiers de l'Anses.
const produits = `\uFEFFtype produit;numero AMM;nom produit;seconds noms commerciaux;titulaire;gamme usage;mentions autorisees;Substances actives;fonctions;Etat d’autorisation;Date de retrait du produit;
PPP;1000001;CUIVROL 20;VERDOR | CUIVROL PRO;ACME;Professionnel;Liste biocontrôle | Utilisable en agriculture biologique;cuivre (Copper) 200.0 g/kg;Fongicide | Bactéricide;AUTORISE;;
PPP;1000002;CUIVROL JARDIN;;ACME;Amateur / emploi autorisé dans les jardins;;cuivre;Fongicide;AUTORISE;;
PPP;1000003;VIEUX CUIVROL;;ACME;;;cuivre;Fongicide;RETIRE;01/02/2024;
PPP;1000004;ANTIQUE;;ACME;;;cuivre;Fongicide;RETIRE;01/02/1999;
PPP;1000005;BLEDOR;;ACME;Professionnel;;tébuconazole;Fongicide;AUTORISE;;
MFSC;1000006;ENGRAIS;;ACME;Professionnel;;;;AUTORISE;;
`;
const usages = `numero AMM;identifiant usage;mentions autorisees;stade cultural min (BBCH);stade cultural max (BBCH);etat usage;dose retenue;dose retenue unite;delai avant recolte jour;nombre max d'application;date fin utilisation;condition emploi;ZNT aquatique (en m);ZNT arthropodes non cibles (en m);ZNT plantes non cibles (en m);mentions autorisees;
1000001;Vigne*Trt Part.Aer.*Mildiou(s);;15;91;Autorisé;3.75;kg/ha;21;4;;"Ne pas dépasser ; voir étiquette";20.0;;;;
1000001;Vigne*Trt Part.Aer.*Mildiou(s);;15;91;Autorisé;3.75;kg/ha;21;4;;"ne pas dépasser ; voir étiquette";20.0;;;;
1000001;Vigne*Trt Part.Aer.*Black rot;;;;Retrait;2.0;kg/ha;21;4;31/12/2025;;5.0;;;;
1000001;Traitements généraux*Trt Sol*Limaces et escargots;;;;Autorisé;1.0;kg/hL;;;;;;;;;
1000005;Blé*Trt Part.Aer.*Rouille(s);;;;Autorisé;1.0;L/ha;35;1;;;5.0;;;;
`;
const conditions = `numero AMM;catégorie de condition d’emploi;condition d’emploi libelle;
1000001;Délai de rentrée;Condition: - 24 heures;
1000001;Stockage;Condition: - 90 heures;
`;
const c = construireCatalogue({ produits, usages, conditions }, '2026-12-23', '2018-01-01');
const JOUR = '2026-06-01';
const cuivrol = c.produits.find((p) => p.amm === '1000001')!;

describe('catalogue E-Phy', () => {
  it('garde les produits professionnels et les retraits récents, sans doublon', () => {
    expect(c.produits.map((p) => p.amm)).toEqual(['1000001', '1000003', '1000005']);
    expect(cuivrol.usages).toHaveLength(3);
    expect(cuivrol.usages[0]).toMatchObject({ dose: 3.75, dar: 21, znt: 20, nbMax: 4, condition: 'Ne pas dépasser ; voir étiquette' });
    expect(cuivrol.rentree).toBe('24 heures');
  });

  it('refuse un fichier dont les colonnes ont changé', () => {
    expect(() => construireCatalogue({ produits, usages: 'a;b\n1;2\n', conditions }, '2026-12-23', '2018-01-01')).toThrow('colonne');
  });

  it('lit les guillemets, les retours à la ligne et les fins de ligne Windows', () => {
    expect(lireCsv('a;b\r\n"x ""y""\nz";2\r\n')).toEqual([{ a: 'x "y"\nz', b: '2' }]);
  });

  it('cherche par nom, autre nom, substance et AMM', () => {
    const amms = (t: string, f: 'Vigne' | 'Toutes' = 'Vigne') => chercherEphy(c, t, f, JOUR).map((p) => p.amm);
    expect(amms('cuivrol')).toEqual(['1000001', '1000003']); // le retiré en dernier
    expect(amms('verdor')).toEqual(['1000001']);
    expect(amms('Tebuconazole')).toEqual([]); // pas d'usage vigne
    expect(amms('tébuconazole', 'Toutes')).toEqual(['1000005']);
    expect(amms('1000005')).toEqual(['1000005']);
    expect(amms('c')).toEqual([]);
  });

  it('écarte les usages terminés, garde ceux en délai', () => {
    expect(usagesPour(cuivrol, 'Vigne', JOUR).map(libelleUsage)).toEqual(['Vigne · Mildiou(s)', 'Traitements généraux · Sol · Limaces et escargots']);
    expect(usagesPour(cuivrol, 'Vigne', '2025-12-31')).toHaveLength(3);
  });

  it("remplit la fiche avec l'usage choisi et le nom cherché", () => {
    expect(ficheDepuisEphy(cuivrol, cuivrol.usages[0], 'verdor')).toEqual({
      nom: 'VERDOR', amm: '1000001', famille: 'fongicide', biocontrole: true,
      dose: { dose: 3.75, unite: 'kg' }, darJours: 21, zntM: 20, dreHeures: 24,
    });
  });

  it('convertit les doses en L ou kg par hectare, sinon rien', () => {
    const d = (dose: number, uniteDose: string) => doseParHa({ usage: '', dose, uniteDose } as UsageEphy);
    expect(d(0.5, 'g/m²')).toEqual({ dose: 5, unite: 'kg' });
    expect(d(125, 'mL/ha')).toEqual({ dose: 0.125, unite: 'L' });
    expect(d(1, 'L/hL')).toBeUndefined();
    expect(d(500, 'diffuseurs/ha')).toBeUndefined();
  });

  it('lit le délai de rentrée en plein champ', () => {
    expect(heuresRentree('6 heures pour les usages en plein champ et 8 heures pour les applications en milieu fermé')).toBe(6);
    expect(heuresRentree('48 heures.')).toBe(48);
    expect(heuresRentree('Attendre le séchage complet')).toBeUndefined();
    expect(heuresRentree("5 jours pour l'usage sur vigne.")).toBeUndefined();
  });

  it('extrait un fichier du zip sans dépendance', () => {
    const zip = Buffer.from(zipSync({ 'a.csv': strToU8('un'), 'dossier/b.csv': strToU8('deux '.repeat(500)) }));
    expect(extraireZip(zip, 'b.csv')!.toString()).toBe('deux '.repeat(500));
    expect(extraireZip(zip, 'absent.csv')).toBeNull();
  });
});
