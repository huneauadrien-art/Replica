// Données du registre. Tout est stocké sur le téléphone (voir src/data/store.tsx).

/** Un anneau de polygone : liste de [longitude, latitude] en WGS84. */
export type Anneau = [number, number][];

export type Parcelle = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  nom: string;
  /** Surface en hectares (surface PAC si elle existe, sinon calculée). */
  surfaceHa: number;
  /** Culture choisie (Vigne, Céréales, Jachère…). Vide : déduite du code PAC. */
  culture?: string;
  cepage?: string;
  /** Hors vigne : largeur de la rampe du pulvérisateur, en mètres. */
  largeurM?: number;
  /** Distance entre deux rangs, en mètres. */
  ecartementM?: number;
  /** Nombre de rangs traités à chaque passage du pulvérisateur. */
  rangsParPassage?: number;
  /** Code culture PAC (VRC, VRT…). */
  codeCulture?: string;
  /** Anneaux du contour (extérieurs et trous), vide si la parcelle est saisie à la main. */
  contour: Anneau[];
  /** Attributs bruts du fichier importé, gardés pour référence. */
  attributs?: Record<string, string | number | null>;
  archivee?: boolean;
};

export type Unite = 'L' | 'kg';

/** Famille du produit pour l'IFT : les herbicides sont comptés à part, les adjuvants pas du tout. */
export type FamilleIft = 'fongicide' | 'insecticide' | 'herbicide' | 'autre' | 'adjuvant';

export type Produit = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  nom: string;
  /** Numéro d'autorisation de mise sur le marché. */
  amm?: string;
  unite: Unite;
  /** Dose maximale homologuée sur vigne, par hectare (dans l'unité du produit). */
  doseMaxHa?: number;
  /** Dose de référence pour l'IFT, par hectare. Vide : la dose maximale homologuée. */
  doseRefHa?: number;
  famille?: FamilleIft;
  /** Produit de biocontrôle (liste officielle) : IFT compté à part, hors total. */
  biocontrole?: boolean;
  /** Délai avant récolte, en jours. */
  darJours?: number;
  /** Zone non traitée, en mètres. */
  zntM?: number;
  /** Délai de rentrée dans la parcelle, en heures. */
  dreHeures?: number;
  /** En dessous de cette quantité en stock, l'app affiche une alerte. */
  seuilAlerte?: number;
  archive?: boolean;
  /** Libellés de ce produit sur les factures des fournisseurs, appris à chaque facture. */
  correspondances?: Correspondance[];
};

/** « BOUILLIE BORDELAISE RSR 25 KG » chez tel fournisseur = ce produit ; 1 unité facturée = `facteur` L ou kg. */
export type Correspondance = { fournisseur: string; libelle: string; facteur: number };

/** Entrée ou correction de stock. Les sorties dues aux traitements sont calculées. */
export type MouvementStock = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  produitId: string;
  /** AAAA-MM-JJ */
  date: string;
  type: 'achat' | 'ajustement';
  /** Positive pour une entrée, négative pour une sortie (ajustement). */
  quantite: number;
  fournisseur?: string;
  lot?: string;
  note?: string;
  /** Facture d'achat d'où vient ce mouvement (créé et mis à jour par la facture). */
  factureId?: string;
  /** Prix d'achat hors taxes par L ou par kg. */
  prixUnitaireHT?: number;
};

export type LigneFacture = {
  libelle: string;
  reference?: string;
  /** Quantité facturée, dans l'unité de la facture. */
  quantite: number;
  /** Code d'unité de la facture (KGM, LTR, C62…) ou texte libre. */
  unite?: string;
  prixUnitaireHT?: number;
  montantHT: number;
  tauxTVA?: number;
  /** Produit du stock relié à cette ligne. */
  produitId?: string;
  /** Quantité entrée en stock, en L ou kg du produit. */
  quantiteStock?: number;
  amm?: string;
  lot?: string;
  /** Taxe hors HT de la ligne (redevance pour pollution diffuse…), comptée dans le prix de revient. */
  taxeHT?: number;
};

export type PieceJointe = { id: string; nom: string; type: string; taille: number };

export type FactureAchat = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  type: 'facture' | 'avoir';
  fournisseur: string;
  numero: string;
  /** AAAA-MM-JJ */
  date: string;
  totalHT?: number;
  totalTVA?: number;
  totalTTC?: number;
  /** Taxes hors TVA (redevance pollution…), comprises dans le TTC. */
  taxes?: number;
  /** N° de TVA du fournisseur : sert à retrouver son nom sur les factures suivantes. */
  tvaFournisseur?: string;
  lignes: LigneFacture[];
  /** D'où viennent les lignes : données Factur-X, texte d'un PDF classique, ou saisie. */
  source: 'facturx' | 'pdf' | 'saisie';
  piece?: PieceJointe;
  notes?: string;
};

export type TraitementParcelle = { parcelleId: string; surfaceHa: number };
export type TraitementProduit = { produitId: string; doseHa: number };

export type Traitement = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  /** AAAA-MM-JJ */
  date: string;
  /** HH:MM */
  heureDebut?: string;
  heureFin?: string;
  parcelles: TraitementParcelle[];
  produits: TraitementProduit[];
  operateur: string;
  materiel?: string;
  /** Cible visée (mildiou, oïdium…). */
  cible?: string;
  /** Stade phénologique BBCH. */
  stadeBBCH?: string;
  volumeBouillieHa?: number;
  ventKmh?: number;
  temperatureC?: number;
  notes?: string;
};

export type TypeMateriel = 'tracteur' | 'enjambeur' | 'pulverisateur' | 'outil' | 'vehicule' | 'autre';

export type Materiel = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  nom: string;
  type: TypeMateriel;
  /** Ce que compte le compteur ; absent : pas de compteur. */
  compteur?: 'h' | 'km';
  /** Compteur au moment de l'ajout dans l'app. */
  compteurInitial?: number;
  immatriculation?: string;
  notes?: string;
  archive?: boolean;
};

export type Cuve = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  nom: string;
  capaciteL?: number;
  /** En dessous, l'app affiche une alerte. */
  seuilL?: number;
  archive?: boolean;
};

/**
 * Mouvement de carburant. `litres` : quantité livrée ou mise dans le matériel ;
 * pour une jauge, le niveau mesuré dans la cuve (il remplace le niveau calculé).
 */
export type Carburant = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  type: 'livraison' | 'plein' | 'jauge';
  /** AAAA-MM-JJ */
  date: string;
  /** HH:MM */
  heure?: string;
  litres: number;
  /** Absente pour un plein en station. */
  cuveId?: string;
  materielId?: string;
  /** Compteur du matériel au moment du plein. */
  compteur?: number;
  /** Prix HT par litre (livraison ou plein en station). */
  prixL?: number;
  fournisseur?: string;
  operateur?: string;
  note?: string;
};

export type Entretien = {
  id: string;
  /** Heure de la dernière modification (synchronisation avec le NAS). */
  maj?: number;
  materielId: string;
  /** AAAA-MM-JJ */
  date: string;
  /** Vidange, filtres, contrôle du pulvérisateur… */
  libelle: string;
  compteur?: number;
  coutHT?: number;
  /** Prochaine échéance, au compteur et / ou à une date. */
  prochainCompteur?: number;
  prochaineDate?: string;
  note?: string;
};

export type Donnees = {
  version: 1;
  parcelles: Parcelle[];
  produits: Produit[];
  mouvements: MouvementStock[];
  traitements: Traitement[];
  factures: FactureAchat[];
  materiels: Materiel[];
  cuves: Cuve[];
  carburant: Carburant[];
  entretiens: Entretien[];
};

export const DONNEES_VIDES: Donnees = {
  version: 1,
  parcelles: [],
  produits: [],
  mouvements: [],
  traitements: [],
  factures: [],
  materiels: [],
  cuves: [],
  carburant: [],
  entretiens: [],
};
