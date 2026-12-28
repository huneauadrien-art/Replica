# Carte de reconnaissance : Mon carnet agri (appli web)

Périmètre proposé (à confirmer) : ce qui manque à Registre Vigne, c'est-à-dire la cuve GNR
et les pleins, le matériel et son entretien, la recherche E-Phy, la carte et les travaux
des champs. Élevage, CUMA, prestations et communauté sont hors périmètre.
Pour : le domaine de l'utilisateur (outil interne, pas un produit à vendre).
Date : 2026-12-28

> **Limite.** Seuls trois écrans ont été vus : connexion, création de compte et politique de
> confidentialité. Le reste est derrière un compte, qui n'a pas été créé ni contourné. Le
> menu complet est connu car son texte est présent dans la page publique. Les écrans
> intérieurs sont donc **déduits de leur nom** : champs, étapes et états sont à confirmer.
> Le code de l'appli n'a pas servi de source.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | page d'accueil / connexion | https://moncarnetagri.fr/ (même appli que https://mon-carnet-agri.netlify.app/) | menu complet, mention « bêta », gratuite |
| 2 | création de compte | même page, « Créer un compte » | champs et cases de partage |
| 3 | politique de confidentialité (16/12/2026) | https://moncarnetagri.fr/confidentialite.html | données gardées, droits, services extérieurs, hébergement : la source la plus riche |
| 4 | catalogue E-Phy ouvert (Anses) | https://www.data.gouv.fr/datasets/575e9fac88ee38072a640390 | extrait de recherche seulement : CSV, mise à jour hebdomadaire, Licence Ouverte avec mention de la source |

Aucune aide en ligne, fiche de magasin d'applis, vidéo, page d'avis ou API publique trouvée.
Pas de conditions d’utilisation trouvées : seule la politique de confidentialité est publiée.

## Ce qu'est l'appli

Créée par un agriculteur pour les agriculteurs, en bêta, gratuite. Très large : une
cinquantaine d'entrées de menu en 9 rubriques. Le badge « GNR » et les écrans de cuve
en tête indiquent que le carburant en est le cœur.

## Boucle principale (déduite)

Une livraison remplit la cuve → chaque plein d'un matériel la vide → l'appli montre ce
qui reste, prévient quand la cuve est presque vide, et donne consommation et coût par matériel.

## Écrans

« Vu » = observé. « Menu » = seul le nom est connu.

| ID | écran | accès | rôle | composants clés | états | preuve |
| --- | --- | --- | --- | --- | --- | --- |
| S01 | Connexion | ouverture | entrer | mail, mot de passe, 2 boutons, « Mot de passe oublié ? » | vide | vu |
| S02 | Créer un compte | S01 | ouvrir un compte | prénom, mail, mot de passe (8 min.), 2 cases de partage facultatives | vide | vu |
| S03 | Confidentialité | S01, S02 | expliquer les données | texte | rempli | vu |
| S04 | Accueil / menu | après S01 | aller partout | date, cours de la semaine, recherche, tuiles par rubrique, choix Mon exploitation / Ferme de démo | chargement | texte seul |
| S05 | Ma cuve | Au quotidien | niveau restant | jauge probable | presque vide | menu |
| S06 | Plein matériel à la ferme | Au quotidien | sortir du GNR de la cuve | formulaire | à voir | menu |
| S07 | Livraison | Au quotidien | remplir la cuve | formulaire, prix | à voir | menu |
| S08 | Plein en station | Au quotidien | plein hors cuve | formulaire | à voir | menu |
| S09 | Tâches | Au quotidien | choses à faire | liste | à voir | menu |
| S10 | Échéances et rappels | Au quotidien | dates limites | liste, notification | à voir | menu + source 3 |
| S11 | Météo et radar | Au quotidien | prévoir | prévisions, radar | à voir | menu + source 3 |
| S12 | Pluviométrie | Au quotidien | noter la pluie | formulaire | à voir | menu |
| S13 | Mes parcelles | Mes champs | carte et liste | photo aérienne, contours PAC | à voir | menu + source 3 |
| S14 | Travaux des champs | Mes champs | noter une intervention | formulaire | à voir | menu |
| S15 | Épandage / Pulvé | Mes champs | noter un épandage ou un traitement | formulaire | à voir | menu |
| S16 | E-Phy | Mes champs | chercher un produit autorisé | recherche, fiche | à voir | menu + source 3 |
| S17 | Analyses, compostage, irrigation | Mes champs (3 entrées) | suivis complémentaires | formulaires, alerte de fin d'irrigation | à voir | menu + source 3 |
| S18 | Main-d'œuvre et heures | Mes champs (2 entrées) | heures des saisonniers | liste, lien personnel du saisonnier | à voir | menu + source 3 |
| S19 | Matériels et véhicules | Matériel | parc | liste, fiche | à voir | menu |
| S20 | Entretien et réglages | Matériel (2 entrées) | suivre l'entretien, garder les réglages | liste, formulaire | à voir | menu |
| S21 | Journal, totaux et coûts | Matériel (3 entrées) | bilan carburant et coût d'usage | tableaux | à voir | menu |
| S22 | Mes stocks | Gestion | stock de la ferme | liste | à voir | menu |
| S23 | Pesées, frais, plan, cahiers des charges | Gestion (4 entrées) | divers | à voir | à voir | menu |
| S24 | Export de données | Gestion | tableaux Excel | boutons d'export | à voir | menu |
| S25 | Gérer mon compte | Mon compte | vie privée, partages, suppression | cases à cocher | à voir | source 3 |

Rubriques vues au menu et laissées de côté : Mon élevage (8 entrées), Ma CUMA (7),
Prestations (3), devis et facturation (2), Entre agriculteurs (6).

## Parcours

Les clics ne sont pas mesurés, faute de compte.

```
F01 Créer un compte (vu jusqu'au bouton final)
    S01 -> S02 -> S04
    edge : mail déjà utilisé, mot de passe trop court, mot de passe oublié

F02 Enregistrer une livraison de GNR (déduit)
    S04 -> S07 -> S05
    edge : plusieurs cuves, quantité au-dessus de la capacité, date passée

F03 Faire le plein d'un tracteur à la ferme (déduit)
    S04 -> S06 -> S05
    edge : cuve insuffisante, matériel absent de la liste, pas de réseau dans la cour

F04 Savoir ce que consomme un matériel (déduit)
    S04 -> S19 -> S21
    edge : heures du compteur non saisies, pleins en station et à la ferme mélangés

F05 Trouver un produit autorisé (déduit)
    S04 -> S16
    edge : produit retiré, plusieurs usages, nom commercial proche, pas de réseau

F06 Noter un travail ou un épandage (déduit)
    S04 -> S14 ou S15 -> S13
    edge : plusieurs parcelles, surface partielle

F07 Suivre l'entretien d'un matériel (déduit)
    S19 -> S20 -> S10
    edge : échéance en heures ou en date, entretien en retard
```

## Composants

| composant | variantes | états | utilisé sur |
| --- | --- | --- | --- |
| Bouton | principal, secondaire, lien souligné | normal (vu) ; autres à voir | S01, S02 |
| Champ de saisie | texte, mail, mot de passe | vide (vu) ; erreur à voir | S01, S02 |
| Case à cocher | partage facultatif | décochée par défaut (vu) | S02 |
| Carte sur fond clair | formulaire | (vu) | S01, S02 |
| Recherche de menu | — | à voir | S04 |
| Tuile de menu | icône + libellé, mention « en test » ou « en cours de développement » | à voir | S04 |
| Jauge de cuve | — | à voir | S05 |
| Carte géographique | photo aérienne, plan, satellite | à voir | S13 |

## Modèle de données déduit

```
Cuve        id, nom, capacite_l, seuil_alerte_l
            evidence : S05, alerte « cuve presque vide » (3) ; confidence : medium
Livraison   id, cuve_id, date, litres, prix, fournisseur
            evidence : S07, partage du prix du GNR (2) ; confidence : medium
Materiel    id, nom, type, compteur (heures ou km)
            evidence : S19, coût par matériel (2, 3) ; confidence : high (compteur : guess)
Plein       id, materiel_id, cuve_id (vide si station), date, litres, compteur
            evidence : S06, S08 ; confidence : medium
Entretien   id, materiel_id, date, libelle, prochaine_echeance
            evidence : S20, échéances (3) ; confidence : medium
Reglage     id, materiel_id, libelle, valeur        confidence : guess
Parcelle    id, nom, contour, culture, surface_ha
            evidence : S13, hectares par culture (3) ; confidence : high
Travail     id, date, type, parcelles, materiel_id  evidence : S14 ; confidence : guess
Traitement  id, date, parcelles, produits           evidence : S15, registre phyto (3) ; confidence : medium
Saisonnier  id, nom, prenom, lien_personnel         evidence : (3) ; confidence : high
Heures      id, saisonnier_id, date, duree          evidence : S18, (3) ; confidence : high
Tache       id, libelle, date, faite                confidence : guess
Echeance    id, libelle, date                       evidence : S10, (3) ; confidence : medium
Ferme       id, nom, departement, type, taille, siret   evidence : (3) ; confidence : high
Membre      utilisateur_id, ferme_id, droits, administrateur   evidence : (3) ; confidence : high
```

Relations : Ferme 1-n Cuve / Matériel / Parcelle / Membre, Cuve 1-n Livraison,
Matériel 1-n Plein / Entretien / Réglage, Saisonnier 1-n Heures, Travail n-n Parcelle.

Pour Registre Vigne, les nouvelles collections seraient d'abord `cuves`, `livraisons`,
`materiels`, `pleins`, `entretiens`. Il n'y a besoin ni de Ferme ni de Membre : une seule
exploitation, un seul code d'accès.

## Services extérieurs qu'elle utilise (source 3)

| service | usage | pour Registre Vigne |
| --- | --- | --- |
| Anses E-Phy | produits phyto | le plus utile : fin de la saisie à la main du nom et de l'AMM |
| IGN Géoplateforme | photos aériennes, plans, parcelles PAC | fond de carte sous les contours déjà importés |
| Open-Meteo | prévisions, pluie | complète la station Davis, qui ne prévoit pas |
| RainViewer | radar de pluie | secondaire |
| Commission européenne | cours des marchés | secondaire |

Les conditions de chaque service sont à lire avant de s'y brancher. Autre différence :
elle garde les données dans le cloud (Irlande) ; Registre Vigne les garde sur le NAS.

## Tableau des fonctionnalités

Voir `features-carnet-agri.csv`. Must : 11, should : 13, could : 14, skip : 7.

## Hors périmètre (ne peut pas ou ne doit pas être repris)

- **Communauté** (chat, annonces, bourse aux travaux, prix moyens) : elle vaut par ses utilisateurs et leurs données.
- **Nom, textes, icônes, couleurs et code** de l'appli : à son auteur. On reprend des idées de fonctions, rien d'autre.
- **Élevage, CUMA, prestations** : sans objet connu pour ce domaine.
- **Devis et factures de vente** : déjà écartés (vente en coopérative ou négoce).

## Taille

25 écrans regroupés, 7 parcours, 15 entités dans le périmètre.
Parties difficiles : fichiers E-Phy (volumineux, produits à plusieurs usages, lecture hors
réseau), carte aérienne sur Android, iPhone et web, notifications depuis le NAS.
Taille : **L** pour tout le périmètre, **S à M** pour cuve + matériel + pleins seuls.

## Prochaines sources

Avec un compte ouvert par l'utilisateur, des captures de Ma cuve, Plein matériel, Mes
matériels et E-Phy suffiraient à confirmer l'essentiel (sans données personnelles visibles).
