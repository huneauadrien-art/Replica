// Catalogue officiel des produits phyto (données ouvertes E-Phy, Anses, Licence Ouverte).
// Le NAS télécharge les fichiers CSV et en tire un catalogue réduit ; l'app y cherche hors réseau.

import { normaliser } from './factures';
import type { FamilleIft, Unite } from './types';

/** À augmenter si la forme du catalogue change : l'app demande alors de mettre le NAS à jour. */
export const FORMAT_EPHY = 1;

export type UsageEphy = {
  /** « Vigne*Trt Part.Aer.*Mildiou(s) » */
  usage: string;
  dose?: number;
  uniteDose?: string;
  /** Délai avant récolte, en jours. */
  dar?: number;
  /** Nombre maximal d'applications. */
  nbMax?: number;
  /** ZNT aquatique, en mètres. */
  znt?: number;
  zntArthropodes?: number;
  zntPlantes?: number;
  /** Stades BBCH entre lesquels l'usage est permis. */
  bbchMin?: string;
  bbchMax?: string;
  /** Usage retiré ; encore permis jusqu'à `fin` si la date est donnée. */
  retire?: boolean;
  /** Fin d'utilisation, AAAA-MM-JJ. */
  fin?: string;
  condition?: string;
};

export type ProduitEphy = {
  amm: string;
  nom: string;
  autresNoms?: string[];
  titulaire?: string;
  substances?: string[];
  fonctions?: string[];
  mentions?: string[];
  adjuvant?: boolean;
  /** Date de retrait (AAAA-MM-JJ), ou « ? » si elle n'est pas connue. */
  retire?: string;
  /** Délai de rentrée, tel qu'écrit dans l'autorisation. */
  rentree?: string;
  usages: UsageEphy[];
};

export type CatalogueEphy = {
  format: number;
  /** Date de mise à jour des données par l'Anses, AAAA-MM-JJ. */
  date: string;
  produits: ProduitEphy[];
};

// --- lecture des fichiers de l'Anses ----------------------------------------

/** CSV à point-virgule, guillemets facultatifs. Une fiche par ligne, clés = titres sans espaces autour. */
export function lireCsv(texte: string): Record<string, string>[] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = '';
  let guillemets = false;
  const t = texte.charCodeAt(0) === 0xfeff ? texte.slice(1) : texte;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c !== '"') cellule += c;
      else if (t[i + 1] === '"') {
        cellule += '"';
        i++;
      } else guillemets = false;
    } else if (c === '"' && cellule === '') guillemets = true;
    else if (c === ';') {
      ligne.push(cellule);
      cellule = '';
    } else if (c === '\n') {
      ligne.push(cellule);
      lignes.push(ligne);
      ligne = [];
      cellule = '';
    } else if (c !== '\r') cellule += c;
  }
  if (cellule || ligne.length) lignes.push([...ligne, cellule]);
  const titres = (lignes.shift() ?? []).map((x) => x.trim());
  return lignes
    .filter((l) => l.some(Boolean))
    .map((l) => {
      const o: Record<string, string> = {};
      // Un titre en double (« mentions autorisees ») : la première colonne compte.
      titres.forEach((k, i) => {
        if (k && !(k in o)) o[k] = (l[i] ?? '').trim();
      });
      return o;
    });
}

const dateIso = (s?: string) => {
  const m = s?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
};
const nombre = (s?: string) => {
  const n = s ? Number(s.replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const liste = (s?: string) => {
  const l = [...new Set((s ?? '').split('|').map((x) => x.trim()).filter(Boolean))];
  return l.length ? l : undefined;
};

/** Réunit les trois fichiers de l'Anses. Garde les produits professionnels autorisés, et les retirés depuis `retiresDepuis`. */
export function construireCatalogue(
  csv: { produits: string; usages: string; conditions: string },
  date: string,
  retiresDepuis: string,
): CatalogueEphy {
  const parAmm = new Map<string, ProduitEphy>();
  const colonnes = (l: Record<string, string>[], ...noms: string[]) => {
    for (const n of noms) if (!l[0] || !(n in l[0])) throw new Error(`fichier E-Phy inattendu : colonne « ${n} » absente`);
    return l;
  };
  // L'apostrophe de « Etat d’autorisation » peut changer : on retrouve la colonne par son début.
  const produits = colonnes(lireCsv(csv.produits), 'type produit', 'numero AMM', 'nom produit', 'gamme usage');
  const colEtat = Object.keys(produits[0]).find((k) => /^etat d.autorisation$/i.test(k));
  if (!colEtat) throw new Error("fichier E-Phy inattendu : état d'autorisation absent");
  for (const x of produits) {
    if (x['type produit'] === 'MFSC' || /^Amateur/.test(x['gamme usage'])) continue;
    const retrait = x[colEtat] === 'AUTORISE' ? undefined : (dateIso(x['Date de retrait du produit']) ?? '?');
    if (retrait && (retrait === '?' || retrait < retiresDepuis)) continue;
    parAmm.set(x['numero AMM'], {
      amm: x['numero AMM'],
      nom: x['nom produit'],
      autresNoms: liste(x['seconds noms commerciaux']),
      titulaire: x['titulaire'] || undefined,
      substances: liste(x['Substances actives']),
      fonctions: liste(x['fonctions']),
      mentions: liste(x['mentions autorisees']),
      adjuvant: x['type produit'] === 'ADJUVANT' || undefined,
      retire: retrait,
      usages: [],
    });
  }

  const vus = new Set<string>();
  for (const x of colonnes(lireCsv(csv.usages), 'numero AMM', 'identifiant usage', 'dose retenue', 'dose retenue unite', 'delai avant recolte jour', 'etat usage', 'date fin utilisation', 'ZNT aquatique (en m)')) {
    const p = parAmm.get(x['numero AMM']);
    if (!p) continue;
    const u: UsageEphy = {
      usage: x['identifiant usage'],
      dose: nombre(x['dose retenue']),
      uniteDose: x['dose retenue unite'] || undefined,
      dar: nombre(x['delai avant recolte jour']),
      nbMax: nombre(x["nombre max d'application"]),
      znt: nombre(x['ZNT aquatique (en m)']),
      zntArthropodes: nombre(x['ZNT arthropodes non cibles (en m)']),
      zntPlantes: nombre(x['ZNT plantes non cibles (en m)']),
      bbchMin: x['stade cultural min (BBCH)'] || undefined,
      bbchMax: x['stade cultural max (BBCH)'] || undefined,
      retire: x['etat usage'] === 'Retrait' || undefined,
      fin: dateIso(x['date fin utilisation']),
      condition: x['condition emploi'] || undefined,
    };
    // Le fichier répète certaines lignes à l'identique (à une majuscule près).
    const cle = `${p.amm} ${JSON.stringify(u).toLowerCase()}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    p.usages.push(u);
  }

  const conditions = colonnes(lireCsv(csv.conditions), 'numero AMM');
  const colCategorie = Object.keys(conditions[0]).find((k) => /^cat.gorie/i.test(k));
  const colLibelle = Object.keys(conditions[0]).find((k) => /libelle$/i.test(k));
  if (!colCategorie || !colLibelle) throw new Error("fichier E-Phy inattendu : conditions d'emploi");
  for (const x of conditions) {
    const p = parAmm.get(x['numero AMM']);
    if (!p || !/^d.lai de rentr.e$/i.test(x[colCategorie])) continue;
    const texte = x[colLibelle].replace(/^Condition\s*:\s*-?\s*/, '').trim();
    if (texte) p.rentree = p.rentree ? `${p.rentree} ${texte}` : texte;
  }
  return { format: FORMAT_EPHY, date, produits: [...parAmm.values()] };
}

// --- recherche --------------------------------------------------------------

export type FiltreCulture = 'Vigne' | 'Céréales' | 'Toutes';
export const FILTRES_CULTURE: FiltreCulture[] = ['Vigne', 'Céréales', 'Toutes'];

const CEREALES = ['Blé', 'Orge', 'Seigle', 'Avoine', 'Maïs', 'Sorgho', 'Riz', 'Sarrasin', 'Céréales', 'Céréales à paille', 'Grandes cultures'];
/** Usages valables quelle que soit la culture. */
const COMMUNS = ['Traitements généraux', 'Adjuvants'];

export const cultureUsage = (u: UsageEphy) => u.usage.split('*')[0];

/** Encore permis à cette date : ni retiré, ni au-delà de la fin d'utilisation. */
export const usageValable = (u: UsageEphy, jour: string) => (u.fin ? u.fin >= jour : !u.retire);

/** Usages permis à cette date pour la culture, ceux de la culture d'abord. */
export function usagesPour(p: ProduitEphy, filtre: FiltreCulture, jour: string): UsageEphy[] {
  const propres = filtre === 'Vigne' ? ['Vigne'] : CEREALES;
  const rang = (u: UsageEphy) => (filtre === 'Toutes' || propres.includes(cultureUsage(u)) ? 0 : COMMUNS.includes(cultureUsage(u)) ? 1 : 2);
  return p.usages
    .filter((u) => usageValable(u, jour) && rang(u) < 2)
    .sort((a, b) => rang(a) - rang(b) || a.usage.localeCompare(b.usage, 'fr') || (b.dose ?? 0) - (a.dose ?? 0));
}

/** Produit utilisable à cette date. Un produit retiré peut garder un délai d'écoulement par usage. */
export const produitUtilisable = (p: ProduitEphy, jour: string) => !p.retire || p.usages.some((u) => u.fin && u.fin >= jour);

const index = new WeakMap<ProduitEphy, { noms: string[]; tout: string }>();
function indexer(p: ProduitEphy) {
  let i = index.get(p);
  if (!i) {
    const noms = [p.nom, ...(p.autresNoms ?? [])].map(normaliser);
    i = { noms, tout: ` ${p.amm} ${noms.join(' ')} ${normaliser((p.substances ?? []).join(' '))}` };
    index.set(p, i);
  }
  return i;
}

/** Cherche par nom (y compris les autres noms commerciaux), n° AMM ou substance active. */
export function chercherEphy(c: CatalogueEphy, texte: string, filtre: FiltreCulture, jour: string): ProduitEphy[] {
  const q = normaliser(texte).trim();
  if (q.length < 2) return [];
  const mots = q.split(' ');
  const trouves: { p: ProduitEphy; rang: number }[] = [];
  for (const p of c.produits) {
    const { noms, tout } = indexer(p);
    // Un n° AMM complet montre toujours le produit, même retiré ou sans usage sur la culture.
    if (p.amm === q) {
      trouves.push({ p, rang: -1 });
      continue;
    }
    if (!mots.every((m) => tout.includes(` ${m}`))) continue;
    if (filtre !== 'Toutes' && produitUtilisable(p, jour) && usagesPour(p, filtre, jour).length === 0) continue;
    const rangNom = noms.some((n) => n === q) ? 0 : noms.some((n) => n.startsWith(q)) ? 1 : noms.some((n) => mots.every((m) => ` ${n}`.includes(` ${m}`))) ? 2 : 3;
    trouves.push({ p, rang: rangNom + (produitUtilisable(p, jour) ? 0 : 10) });
  }
  return trouves.sort((a, b) => a.rang - b.rang || a.p.nom.localeCompare(b.p.nom, 'fr')).map((x) => x.p);
}

/** Le nom commercial qui correspond à la recherche : « TUTOR » plutôt que le nom principal. */
export function nomTrouve(p: ProduitEphy, texte: string): string {
  const q = normaliser(texte).trim();
  const contient = (n: string) => !!q && q.split(' ').every((m) => ` ${normaliser(n)}`.includes(` ${m}`));
  return contient(p.nom) ? p.nom : ((p.autresNoms ?? []).find(contient) ?? p.nom);
}

// --- de l'autorisation à la fiche produit -----------------------------------

const UNITES_HA: Record<string, [Unite, number]> = {
  'L/ha': ['L', 1],
  'mL/ha': ['L', 0.001],
  'kg/ha': ['kg', 1],
  'g/ha': ['kg', 0.001],
  'g/m²': ['kg', 10],
  'mL/m²': ['L', 10],
  'g/10 m²': ['kg', 1],
  'mL/10 m²': ['L', 1],
};

/** Dose par hectare en L ou kg ; undefined si l'autorisation l'exprime autrement (L/hL, diffuseurs/ha…). */
export function doseParHa(u: UsageEphy): { dose: number; unite: Unite } | undefined {
  const c = u.uniteDose ? UNITES_HA[u.uniteDose] : undefined;
  if (!c || !u.dose) return undefined;
  return { dose: Math.round(u.dose * c[1] * 1e6) / 1e6, unite: c[0] };
}

/** « Vigne*Trt Part.Aer.*Mildiou(s) » → « Vigne · Mildiou(s) » */
export const libelleUsage = (u: UsageEphy) =>
  u.usage
    .split('*')
    .filter((x) => x !== 'Trt Part.Aer.')
    .map((x) => x.replace(/^Trt /, '').replace(/ \(1\)$/, ''))
    .join(' · ');

/** Heures de rentrée en plein champ. Undefined si le texte n'en donne pas, ou parle de jours : à lire. */
export function heuresRentree(texte?: string): number | undefined {
  if (!texte || /\bjours?\b/i.test(texte)) return undefined;
  const pleinChamp = texte.replace(/\d+\s*heures?[^0-9]*?(milieu fermé|sous abri)/gi, '');
  const heures = [...pleinChamp.matchAll(/(\d+)\s*heures?/gi)].map((m) => Number(m[1]));
  return heures.length ? Math.max(...heures) : undefined;
}

export function familleEphy(p: ProduitEphy): FamilleIft {
  if (p.adjuvant) return 'adjuvant';
  for (const f of p.fonctions ?? []) {
    if (/^herbicide/i.test(f)) return 'herbicide';
    if (/^fongicide/i.test(f)) return 'fongicide';
    if (/^(insecticide|acaricide)/i.test(f)) return 'insecticide';
  }
  return 'autre';
}

export const estBiocontrole = (p: ProduitEphy) => (p.mentions ?? []).some((m) => /biocontr.le/i.test(m));

export type FicheEphy = {
  nom: string;
  amm: string;
  famille: FamilleIft;
  biocontrole: boolean;
  dose?: { dose: number; unite: Unite };
  darJours?: number;
  zntM?: number;
  dreHeures?: number;
};

/** Ce qui remplit la fiche produit de l'app, pour l'usage choisi. */
export const ficheDepuisEphy = (p: ProduitEphy, u: UsageEphy | undefined, recherche: string): FicheEphy => ({
  nom: nomTrouve(p, recherche),
  amm: p.amm,
  famille: familleEphy(p),
  biocontrole: estBiocontrole(p),
  dose: u && doseParHa(u),
  darJours: u?.dar,
  zntM: u?.znt,
  dreHeures: heuresRentree(p.rentree),
});
