# Registre Vigne — notes pour Claude

Appli pour un domaine viticole (vigne + champs + jachères) : registre phytosanitaire,
stock de produits, factures d'achat, synchronisation entre téléphones via un NAS.
L'utilisateur est viticulteur, francophone, non développeur : répondre en français
simple, guider pas à pas dans les interfaces (UGOS, GitHub), ne jamais supposer qu'il
sait lancer des commandes.

## Organisation

- `app/` : app Expo (SDK 57, Expo Router, TypeScript) pour Android, iOS et web.
  - `src/core/` : logique sans dépendance au téléphone, testée avec vitest
    (`registre.ts`, `factures.ts`, `facturx.ts` Factur-X/CII, `facturePdf.ts` +
    `pdfTexte.ts` + `pdfFlux.ts` lecture des PDF classiques, `sync.ts`,
    `shapefile.ts` + `importParcelles.ts` import PAC Telepac, `cultures.ts`,
    `meteo.ts` lecture WeatherLink et pluie par jour, `ift.ts` IFT par parcelle et culture,
    `ephy.ts` catalogue officiel E-Phy : lecture des CSV, recherche, fiche produit,
    `carburant.ts` cuve de GNR, pleins, consommation, matériel, échéances d'entretien).
  - `src/data/` : stockage local (AsyncStorage, pièces jointes fichiers/IndexedDB),
    synchronisation avec le NAS (`store.tsx`), appels serveur, fichiers.
  - `src/app/` : écrans (onglets Accueil, Parcelles, Traitements, Stock, Registre ;
    `carburant/`, `cuve/`, `materiel/`, `entretien/` depuis l'Accueil ;
    `factures/`, `reglages.tsx` = écran Serveur NAS).
  - `serveur/index.ts` : serveur du NAS (Node sans dépendance) : `/api/etat`,
    `/api/sync`, `/api/pieces/:id`, `/api/meteo`, sert aussi la version web. Interroge la
    station Davis (WeatherLink Live, abonnement gratuit : conditions actuelles toutes les
    15 min, pas d'historique) si `WEATHERLINK_KEY`/`WEATHERLINK_SECRET` sont fournis
    (`WEATHERLINK_STATION` = nom ou n° de la station), et le boîtier WeatherLink Live en
    local chaque minute si `WEATHERLINK_LIVE` = son IP (API `/v1/current_conditions`,
    pluie en clics). Relevés gardés toutes les 5 min dans `donnees/meteo.jsonl`.
  - Catalogue E-Phy (Anses, data.gouv.fr) : le NAS télécharge le zip CSV tous les 3 jours,
    garde `donnees/ephy.json.gz` (`/api/ephy`, `/api/ephy/catalogue`) ; l'app en garde une
    copie hors réseau (`src/data/ephy.ts`). Changer sa forme = augmenter `FORMAT_EPHY`.
    Licence Ouverte : toujours citer « Données E-Phy - Anses » avec la date.
    Pas couverts : permis de commerce parallèle, produits « jardin ».
  - Onglet Météo : `src/app/(onglets)/meteo.tsx`, graphiques SVG dans `src/ui/Graphiques.tsx`.
- `Dockerfile` + `nas/` : image et docker-compose pour le NAS UGREEN DXP2800 (UGOS).
- `.github/workflows/` : apk Android (release `android-latest`), web (GitHub Pages),
  image `ghcr.io/huneauadrien-art/registre-vigne` (publique).
- `replica/` : cartes de reconnaissance (Process2Wine, Smag Farmer, Kolecto, Mon carnet agri) et
  tableaux de fonctionnalités.

## Commandes (dans `app/`)

```bash
npm test                      # vitest
npx tsc --noEmit              # types de l'app
npx tsc -p serveur/tsconfig.json
EXPO_OFFLINE=1 CI=1 npx expo export -p web   # le réseau du conteneur bloque api.expo.dev
```

Le conteneur n'a pas Docker ni accès aux sites web (sauf npm/PyPI) : les builds réels se
font sur GitHub Actions (vérifier les runs avec les outils GitHub). Tests de bout en bout :
Playwright (`/opt/pw-browsers`) contre `dist/` servi par le serveur lancé en local.

## Points à savoir

- Mise à jour du NAS : Arrêter le projet, supprimer le conteneur (Docker › Conteneur ;
  **jamais le projet**), supprimer toutes les images registre-vigne (Docker › Image), puis
  **redéployer** depuis Configuration Compose (« Démarrer » ne recrée pas le conteneur).
  L'écran Serveur NAS affiche la version de l'app et celle du NAS.
- L'utilisateur se sert de l'app sur ordinateur et iPhone (version web servie par le NAS) :
  après une mise à jour, Ctrl + F5 ou fermer et rouvrir l'app.
- Ajouter une collection de données : l'ajouter à `COLLECTIONS` (`sync.ts`), à
  `Donnees`/`DONNEES_VIDES` (`types.ts`) ; le NAS doit être mis à jour. Tant qu'il ne l'est pas, le téléphone garde
  ces fiches en attente (`resteAEnvoyer`) ; une app mise à jour relit tout le NAS (`SCHEMA`).
- Niveau de cuve : la dernière jauge remplace le calcul ; coût d'un plein = prix de la
  dernière livraison avant lui. Consommation : de plein à plein, compteur noté.
- Ne jamais committer de vraies factures, codes d'accès ou données personnelles : le
  dépôt est public. Les tests utilisent des factures fictives (`__tests__/fixtures`).
- Branche de travail : `claude/replica-skill-install-u8a3g6` (pas de PR sans demande).

## Reste à faire (au choix de l'utilisateur)

- GPS du pulvérisateur : tracer la bande traitée sur la parcelle et compter les ha
  (marque/modèle du boîtier de commande encore inconnus ; prévoir un bouton
  Pulvé ON/OFF d'abord, puis capteur Bluetooth). Largeur = rangs × écartement
  (vigne) ou largeur de rampe (`largeurTraitee` dans `cultures.ts`).
- Toutes les interventions (semis, fertilisation, travail du sol, taille, vendange).
- Relier les factures de carburant aux livraisons ; coût du matériel par parcelle.
- Coûts par culture. IFT fait (`ift.ts`, écran `src/app/ift.tsx`) : doses de référence
  saisies à la main par produit (dose maximale reprise d'E-Phy, pas la table officielle IFT), une seule par produit
  (pas par culture ni par cible).
- Accès au NAS depuis l'extérieur (HTTPS ou VPN), nécessaire au GPS sur iPhone.
- Autres formats de factures fournisseurs (le lecteur PDF est réglé sur le modèle
  Groupe Nau : n° AMM et lot sous la ligne, redevance pollution).
