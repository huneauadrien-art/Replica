// Catalogue E-Phy : pris sur le NAS, gardé sur le téléphone pour chercher sans réseau.

import { gunzipSync, strFromU8 } from 'fflate';
import { useEffect, useState } from 'react';
import { FORMAT_EPHY, type CatalogueEphy, type FicheEphy, type UsageEphy } from '../core/ephy';
import { garderLocal, lireLocal } from './pieces';
import { appelServeur, telechargerEphy } from './serveur';
import { useStore } from './store';

const FICHIER = 'ephy.json.gz';

/** Fiche choisie dans l'écran E-Phy, à reprendre par l'écran « Nouveau produit ». */
export const choixEphy: { fiche?: FicheEphy; usage?: UsageEphy } = {};

let enMemoire: CatalogueEphy | null = null;

function ouvrir(octets: Uint8Array): CatalogueEphy | null {
  const c = JSON.parse(strFromU8(gunzipSync(octets))) as CatalogueEphy;
  return c.format === FORMAT_EPHY ? c : null;
}

export function useEphy(): { catalogue: CatalogueEphy | null; chargement: boolean; message?: string } {
  const { synchro, pret } = useStore();
  const [catalogue, setCatalogue] = useState(enMemoire);
  const [chargement, setChargement] = useState(true);
  const [message, setMessage] = useState<string>();
  const serveur = synchro.serveur;

  useEffect(() => {
    if (!pret) return;
    let actif = true;
    (async () => {
      if (!enMemoire) {
        const octets = await lireLocal(FICHIER).catch(() => null);
        if (octets)
          try {
            enMemoire = ouvrir(octets);
          } catch {
            // Copie abîmée : on la reprend sur le NAS.
          }
        if (actif) setCatalogue(enMemoire);
      }
      let probleme: string | undefined;
      if (!serveur) probleme = 'Le catalogue vient du NAS : reliez ce téléphone au serveur NAS (Accueil › Serveur NAS).';
      else
        try {
          const etat = await appelServeur<{ format: number; date?: string; enCours?: boolean; erreur?: string }>(serveur, '/api/ephy');
          if (etat.format !== FORMAT_EPHY) probleme = "L'app et le NAS n'ont pas la même version : mettez les deux à jour.";
          else if (!etat.date) probleme = etat.erreur ?? 'Le NAS télécharge le catalogue. Revenez dans une minute.';
          else if (etat.date !== enMemoire?.date) {
            const octets = await telechargerEphy(serveur);
            enMemoire = ouvrir(octets);
            await garderLocal(FICHIER, octets).catch(() => {});
          }
        } catch (e) {
          const m = (e as Error).message;
          probleme = m.includes('(404)') ? "Le NAS n'a pas encore la recherche E-Phy : mettez-le à jour." : m;
        }
      if (!actif) return;
      setCatalogue(enMemoire);
      setMessage(probleme);
      setChargement(false);
    })();
    return () => {
      actif = false;
    };
  }, [pret, serveur]);

  return { catalogue, chargement, message };
}
