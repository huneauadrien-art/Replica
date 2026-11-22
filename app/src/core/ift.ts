// Indice de fréquence de traitement (IFT) : nombre de doses de référence appliquées par
// hectare sur la campagne. Pour chaque produit d'un traitement sur une parcelle :
//   IFT = (dose appliquée / dose de référence) × (surface traitée / surface de la parcelle)
// L'IFT d'une culture est la moyenne des parcelles pondérée par leur surface.
// Comme dans la méthode officielle : biocontrôle compté à part (hors total), herbicides
// séparés du reste, adjuvants non comptés, et 1 dose par passage si la dose de référence
// n'est pas connue.

import { cultureDe } from './cultures';
import type { Donnees, FamilleIft, Parcelle, Produit } from './types';

export type Ift = { herbicide: number; horsHerbicide: number; biocontrole: number };
/** Total réglementaire : herbicides + hors herbicides (le biocontrôle n'y est pas). */
export const totalIft = (i: Ift) => i.herbicide + i.horsHerbicide;
const vide = (): Ift => ({ herbicide: 0, horsHerbicide: 0, biocontrole: 0 });
const ajouter = (a: Ift, b: Ift, k = 1) => {
  a.herbicide += b.herbicide * k;
  a.horsHerbicide += b.horsHerbicide * k;
  a.biocontrole += b.biocontrole * k;
};

export const FAMILLES: { valeur: FamilleIft; nom: string }[] = [
  { valeur: 'fongicide', nom: 'Fongicide' },
  { valeur: 'insecticide', nom: 'Insecticide' },
  { valeur: 'herbicide', nom: 'Herbicide' },
  { valeur: 'autre', nom: 'Autre' },
  { valeur: 'adjuvant', nom: 'Adjuvant' },
];

export const doseReference = (p: Produit) => p.doseRefHa ?? p.doseMaxHa;

/** Part d'IFT d'un produit à une dose donnée sur toute la surface. */
function iftProduit(p: Produit | undefined, doseHa: number): Ift {
  const r = vide();
  if (!p || p.famille === 'adjuvant' || doseHa <= 0) return r;
  const ref = doseReference(p);
  const v = ref && ref > 0 ? doseHa / ref : 1;
  if (p.biocontrole) r.biocontrole = v;
  else if (p.famille === 'herbicide') r.herbicide = v;
  else r.horsHerbicide = v;
  return r;
}

export type IftParcelle = { parcelle: Parcelle; culture: string; ift: Ift; passages: number };
export type IftCulture = { culture: string; surfaceHa: number; ift: Ift; parcelles: IftParcelle[] };
export type ProduitACompleter = { produit: Produit; sansDose: boolean; sansFamille: boolean };

export function iftCampagne(d: Donnees, annee: number): { cultures: IftCulture[]; aCompleter: ProduitACompleter[] } {
  const produits = new Map(d.produits.map((p) => [p.id, p]));
  const parParcelle = new Map<string, IftParcelle>();
  for (const p of d.parcelles) if (!p.archivee) parParcelle.set(p.id, { parcelle: p, culture: cultureDe(p), ift: vide(), passages: 0 });
  const utilises = new Set<string>();

  for (const t of d.traitements) {
    if (!t.date.startsWith(String(annee))) continue;
    for (const tp of t.parcelles) {
      const x = parParcelle.get(tp.parcelleId);
      if (!x) continue;
      const part = x.parcelle.surfaceHa > 0 ? tp.surfaceHa / x.parcelle.surfaceHa : 1;
      x.passages++;
      for (const pr of t.produits) {
        utilises.add(pr.produitId);
        ajouter(x.ift, iftProduit(produits.get(pr.produitId), pr.doseHa), part);
      }
    }
  }

  const cultures = new Map<string, IftCulture>();
  for (const x of parParcelle.values()) {
    const c = cultures.get(x.culture) ?? { culture: x.culture, surfaceHa: 0, ift: vide(), parcelles: [] };
    c.surfaceHa += x.parcelle.surfaceHa;
    ajouter(c.ift, x.ift, x.parcelle.surfaceHa);
    c.parcelles.push(x);
    cultures.set(x.culture, c);
  }
  const liste = [...cultures.values()]
    .filter((c) => c.parcelles.some((x) => x.passages > 0))
    .map((c) => {
      // Moyenne pondérée par la surface (parcelles non traitées comprises).
      if (c.surfaceHa > 0) {
        const m = vide();
        ajouter(m, c.ift, 1 / c.surfaceHa);
        c.ift = m;
      }
      c.parcelles.sort((a, b) => totalIft(b.ift) + b.ift.biocontrole - (totalIft(a.ift) + a.ift.biocontrole) || a.parcelle.nom.localeCompare(b.parcelle.nom));
      return c;
    })
    .sort((a, b) => b.surfaceHa - a.surfaceHa);

  const aCompleter = [...utilises]
    .map((id) => produits.get(id))
    .filter((p): p is Produit => !!p)
    .map((p) => ({ produit: p, sansDose: p.famille !== 'adjuvant' && !doseReference(p), sansFamille: !p.famille }))
    .filter((x) => x.sansDose || x.sansFamille)
    .sort((a, b) => a.produit.nom.localeCompare(b.produit.nom));

  return { cultures: liste, aCompleter };
}

/** IFT d'un seul traitement (sur la surface traitée), pour l'afficher sur sa fiche. */
export function iftDuTraitement(d: Donnees, produitsTraitement: { produitId: string; doseHa: number }[]): Ift {
  const r = vide();
  for (const pr of produitsTraitement) ajouter(r, iftProduit(d.produits.find((p) => p.id === pr.produitId), pr.doseHa));
  return r;
}

export function iftCsv(cultures: IftCulture[], annee: number): string {
  const n = (v: number) => v.toFixed(2).replace('.', ',');
  const l = [['Campagne', 'Culture', 'Parcelle', 'Surface (ha)', 'Passages', 'IFT total', 'IFT hors herbicides', 'IFT herbicides', 'IFT biocontrôle'].join(';')];
  for (const c of cultures) {
    l.push([annee, c.culture, 'TOUTES', n(c.surfaceHa), '', n(totalIft(c.ift)), n(c.ift.horsHerbicide), n(c.ift.herbicide), n(c.ift.biocontrole)].join(';'));
    for (const x of c.parcelles)
      l.push([annee, c.culture, `"${x.parcelle.nom.replace(/"/g, '""')}"`, n(x.parcelle.surfaceHa), x.passages, n(totalIft(x.ift)), n(x.ift.horsHerbicide), n(x.ift.herbicide), n(x.ift.biocontrole)].join(';'));
  }
  return '﻿' + l.join('\r\n') + '\r\n';
}
