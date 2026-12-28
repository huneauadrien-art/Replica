// Cuve de carburant, pleins, matériel et entretien. Pas d'accès au téléphone ici : tout est testable.

import { normaliser } from './factures';
import { ajouterJours, cellule, fmt, type Alerte } from './registre';
import type { Carburant, Cuve, Donnees, Entretien, Materiel, TypeMateriel } from './types';

export const TYPES_MATERIEL: { valeur: TypeMateriel; nom: string }[] = [
  { valeur: 'tracteur', nom: 'Tracteur' },
  { valeur: 'enjambeur', nom: 'Enjambeur' },
  { valeur: 'pulverisateur', nom: 'Pulvérisateur' },
  { valeur: 'outil', nom: 'Outil' },
  { valeur: 'vehicule', nom: 'Véhicule' },
  { valeur: 'autre', nom: 'Autre' },
];
export const nomType = (t: TypeMateriel) => TYPES_MATERIEL.find((x) => x.valeur === t)?.nom ?? t;

export const dateValide = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
export const heureValide = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const instant = (c: Pick<Carburant, 'date' | 'heure'>) => `${c.date}T${c.heure ?? '12:00'}`;
/** Identifiant d'un mouvement pas encore enregistré : classé après tous les autres de la même minute. */
export const ID_BROUILLON = '~brouillon';
/** Du plus ancien au plus récent. À la même minute, l'ordre de saisie compte (l'identifiant commence par l'heure de création). */
export const parInstant = (a: Carburant, b: Carburant) => instant(a).localeCompare(instant(b)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// --- cuve -------------------------------------------------------------------

/** Litres dans la cuve : la dernière jauge, plus les livraisons, moins les pleins faits depuis. */
export function niveauCuve(d: Donnees, cuveId: string, sansId?: string): number {
  let niveau = 0;
  for (const c of d.carburant.filter((x) => x.cuveId === cuveId && x.id !== sansId).sort(parInstant))
    niveau = c.type === 'jauge' ? c.litres : c.type === 'livraison' ? niveau + c.litres : niveau - c.litres;
  return Math.round(niveau * 100) / 100;
}

export const cuveBasse = (d: Donnees, c: Cuve) => c.seuilL != null && niveauCuve(d, c.id) <= c.seuilL;

/** Prix du litre d'un plein : le sien en station ; à la cuve, celui de la dernière livraison avec prix (à défaut, la suivante). */
export function prixDuPlein(d: Donnees, p: Carburant): number | undefined {
  if (!p.cuveId) return p.prixL;
  const livraisons = d.carburant.filter((x) => x.type === 'livraison' && x.cuveId === p.cuveId && x.prixL != null).sort(parInstant);
  const avant = livraisons.filter((l) => parInstant(l, p) <= 0);
  return (avant[avant.length - 1] ?? livraisons[0])?.prixL;
}

export function controlerCarburant(d: Donnees, c: Carburant, aujourdhui: string): Alerte[] {
  const a: Alerte[] = [];
  if (!dateValide(c.date)) a.push({ niveau: 'bloquant', message: 'Date invalide (AAAA-MM-JJ).' });
  else if (c.date > aujourdhui) a.push({ niveau: 'attention', message: 'La date est dans le futur.' });
  if (c.heure && !heureValide(c.heure)) a.push({ niveau: 'bloquant', message: 'Heure invalide (HH:MM).' });
  if (!(c.type === 'jauge' ? c.litres >= 0 : c.litres > 0)) a.push({ niveau: 'bloquant', message: 'Indiquez les litres.' });
  if (c.type !== 'plein' && !c.cuveId) a.push({ niveau: 'bloquant', message: 'Choisissez la cuve.' });
  if (c.type === 'plein' && !c.materielId) a.push({ niveau: 'bloquant', message: 'Choisissez le matériel.' });
  if (a.some((x) => x.niveau === 'bloquant')) return a;

  const cuve = d.cuves.find((x) => x.id === c.cuveId);
  if (cuve) {
    // Le niveau tient compte de la place de ce mouvement par rapport aux jauges.
    const apres = niveauCuve({ ...d, carburant: [...d.carburant.filter((x) => x.id !== c.id), c] }, cuve.id);
    if (c.type === 'plein' && apres < 0)
      a.push({ niveau: 'attention', message: `${cuve.nom} : il manquerait ${fmt(-apres)} L. Une livraison n'a peut-être pas été saisie ; sinon, faites une jauge.` });
    if (c.type !== 'plein' && cuve.capaciteL != null && (c.type === 'jauge' ? c.litres : apres) > cuve.capaciteL)
      a.push({ niveau: 'attention', message: `${cuve.nom} : ${fmt(c.type === 'jauge' ? c.litres : apres)} L, plus que sa capacité (${fmt(cuve.capaciteL)} L).` });
  }
  const m = d.materiels.find((x) => x.id === c.materielId);
  if (c.type === 'plein' && m?.compteur && c.compteur != null) {
    const releves = relevesCompteur(d, m, c.id);
    const avant = releves.filter((r) => r.quand <= instant(c)).pop();
    const apres = releves.find((r) => r.quand > instant(c));
    if (avant && c.compteur < avant.valeur)
      a.push({ niveau: 'attention', message: `Compteur plus bas que le précédent (${fmt(avant.valeur)} ${m.compteur}). Vérifiez la saisie.` });
    else if (apres && c.compteur > apres.valeur)
      a.push({ niveau: 'attention', message: `Compteur plus haut que le relevé suivant (${fmt(apres.valeur)} ${m.compteur}). Vérifiez la saisie.` });
  }
  return a;
}

// --- compteur et consommation -----------------------------------------------

type Releve = { quand: string; valeur: number };

function relevesCompteur(d: Donnees, m: Materiel, sansId?: string): Releve[] {
  const r: Releve[] = m.compteurInitial != null ? [{ quand: '', valeur: m.compteurInitial }] : [];
  for (const c of d.carburant) if (c.materielId === m.id && c.compteur != null && c.id !== sansId) r.push({ quand: instant(c), valeur: c.compteur });
  for (const e of d.entretiens) if (e.materielId === m.id && e.compteur != null && e.id !== sansId) r.push({ quand: `${e.date}T12:00`, valeur: e.compteur });
  return r.sort((a, b) => a.quand.localeCompare(b.quand) || a.valeur - b.valeur);
}

/** Dernier compteur connu (plein, entretien, ou compteur de départ). */
export const compteurActuel = (d: Donnees, m: Materiel): number | undefined => relevesCompteur(d, m).pop()?.valeur;

export type BilanMateriel = {
  materiel: Materiel;
  litres: number;
  /** Coût HT des pleins dont le prix est connu. */
  coutCarburant: number;
  /** Litres dont le prix n'est pas connu, absents du coût. */
  litresSansPrix: number;
  coutEntretien: number;
  /** Heures ou km entre le premier et le dernier plein retenus. */
  usage?: number;
  /** L/h, ou L/100 km pour un compteur en km. */
  conso?: number;
};

/**
 * Bilan d'une année. La consommation va d'un relevé de compteur à l'autre, en faisant
 * le plein à chaque fois : les litres du premier relevé ont servi avant lui, ils ne comptent pas.
 */
export function bilanMateriel(d: Donnees, m: Materiel, annee: number): BilanMateriel {
  const de = `${annee}-`;
  const pleins = d.carburant.filter((c) => c.type === 'plein' && c.materielId === m.id).sort(parInstant);
  const b: BilanMateriel = { materiel: m, litres: 0, coutCarburant: 0, litresSansPrix: 0, coutEntretien: 0 };
  for (const p of pleins)
    if (p.date.startsWith(de)) {
      b.litres += p.litres;
      const prix = prixDuPlein(d, p);
      if (prix == null) b.litresSansPrix += p.litres;
      else b.coutCarburant += prix * p.litres;
    }
  for (const e of d.entretiens) if (e.materielId === m.id && e.date.startsWith(de)) b.coutEntretien += e.coutHT ?? 0;

  if (m.compteur) {
    // Point de départ : le dernier plein avec compteur avant l'année, sinon le premier de l'année.
    const lus = pleins.map((p, i) => ({ p, i })).filter(({ p }) => p.compteur != null && p.date < `${annee + 1}-`);
    const avant = lus.filter(({ p }) => p.date < de).pop();
    const dansAnnee = lus.filter(({ p }) => p.date.startsWith(de));
    const debut = avant ?? dansAnnee[0];
    const fin = dansAnnee[dansAnnee.length - 1];
    if (debut && fin && fin.i > debut.i) {
      const usage = fin.p.compteur! - debut.p.compteur!;
      if (usage > 0) {
        const litres = pleins.slice(debut.i + 1, fin.i + 1).reduce((s, p) => s + p.litres, 0);
        b.usage = usage;
        b.conso = (litres / usage) * (m.compteur === 'km' ? 100 : 1);
      }
    }
  }
  return b;
}

export const uniteConso = (m: Materiel) => (m.compteur === 'km' ? 'L/100 km' : 'L/h');

export function bilanCuves(d: Donnees, annee: number) {
  const annuel = d.carburant.filter((c) => c.date.startsWith(`${annee}-`));
  const somme = (l: Carburant[]) => l.reduce((s, c) => s + c.litres, 0);
  return {
    livres: somme(annuel.filter((c) => c.type === 'livraison')),
    pleinsCuve: somme(annuel.filter((c) => c.type === 'plein' && c.cuveId)),
    pleinsStation: somme(annuel.filter((c) => c.type === 'plein' && !c.cuveId)),
  };
}

export const anneesCarburant = (d: Donnees, courante: number) =>
  [...new Set([courante, ...d.carburant.map((c) => Number(c.date.slice(0, 4)))])].filter((a) => a > 1900).sort((a, b) => b - a);

// --- entretien --------------------------------------------------------------

export type Echeance = {
  entretien: Entretien;
  materiel: Materiel;
  etat: 'depassee' | 'proche' | 'plus-tard';
  /** « dans 12 h », « dépassé de 3 jours »… */
  texte: string;
};

const PROCHE = { h: 20, km: 500, jours: 30 };

/** Prochaines échéances : pour chaque matériel et chaque type d'entretien, seul le dernier fait compte. */
export function echeances(d: Donnees, aujourdhui: string): Echeance[] {
  const derniers = new Map<string, Entretien>();
  for (const e of [...d.entretiens].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) derniers.set(`${e.materielId}/${normaliser(e.libelle)}`, e);
  const liste: (Echeance & { rang: number })[] = [];
  for (const e of derniers.values()) {
    const m = d.materiels.find((x) => x.id === e.materielId);
    if (!m || m.archive) continue;
    const textes: string[] = [];
    let rang = 2;
    const actuel = compteurActuel(d, m);
    if (m.compteur && e.prochainCompteur != null) {
      const reste = actuel != null ? e.prochainCompteur - actuel : undefined;
      textes.push(
        reste == null ? `à ${fmt(e.prochainCompteur)} ${m.compteur}` : reste > 0 ? `dans ${fmt(reste)} ${m.compteur}` : reste === 0 ? 'à faire maintenant' : `dépassé de ${fmt(-reste)} ${m.compteur}`,
      );
      if (reste != null) rang = Math.min(rang, reste <= 0 ? 0 : reste <= PROCHE[m.compteur] ? 1 : 2);
    }
    if (e.prochaineDate) {
      textes.push(`${e.prochaineDate < aujourdhui ? 'prévu le' : 'avant le'} ${e.prochaineDate}`);
      rang = Math.min(rang, e.prochaineDate < aujourdhui ? 0 : e.prochaineDate <= ajouterJours(aujourdhui, PROCHE.jours) ? 1 : 2);
    }
    if (textes.length) liste.push({ entretien: e, materiel: m, etat: (['depassee', 'proche', 'plus-tard'] as const)[rang], texte: textes.join(', '), rang });
  }
  return liste.sort((a, b) => a.rang - b.rang || a.materiel.nom.localeCompare(b.materiel.nom, 'fr')).map(({ rang: _, ...e }) => e);
}

// --- suppression et export --------------------------------------------------

/** Un matériel ou une cuve déjà utilisés s'archivent : les supprimer fausserait l'historique. */
export const materielUtilise = (d: Donnees, id: string) => d.carburant.some((c) => c.materielId === id) || d.entretiens.some((e) => e.materielId === id);
export const cuveUtilisee = (d: Donnees, id: string) => d.carburant.some((c) => c.cuveId === id);

const LIBELLES = { livraison: 'Livraison', plein: 'Plein', jauge: 'Jauge' } as const;
export const libelleMouvement = (d: Donnees, c: Carburant) =>
  c.type === 'plein' ? `${d.materiels.find((m) => m.id === c.materielId)?.nom ?? '(matériel supprimé)'}${c.cuveId ? '' : ' · en station'}` : LIBELLES[c.type];

export function carburantCsv(d: Donnees, annee: number): string {
  const lignes = d.carburant
    .filter((c) => c.date.startsWith(`${annee}-`))
    .sort(parInstant)
    .map((c) => {
      const m = d.materiels.find((x) => x.id === c.materielId);
      const prix = c.type === 'plein' ? prixDuPlein(d, c) : c.prixL;
      return [
        c.date, c.heure, LIBELLES[c.type], c.cuveId ? (d.cuves.find((x) => x.id === c.cuveId)?.nom ?? '(cuve supprimée)') : 'Station', m?.nom,
        c.litres, prix, c.type !== 'jauge' && prix != null ? Math.round(prix * c.litres * 100) / 100 : undefined,
        c.compteur, c.compteur != null ? m?.compteur : undefined, c.fournisseur, c.operateur, c.note,
      ];
    });
  const titres = ['Date', 'Heure', 'Mouvement', 'Cuve', 'Matériel', 'Litres', 'Prix HT/L', 'Montant HT', 'Compteur', 'Unité compteur', 'Fournisseur', 'Opérateur', 'Note'];
  return '\uFEFF' + [titres, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n') + '\r\n';
}
