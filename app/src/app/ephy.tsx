// Consulter le catalogue officiel, et créer un produit du stock à partir d'une autorisation.

import { router } from 'expo-router';
import { choixEphy } from '../data/ephy';
import { useStore } from '../data/store';
import { Ecran, informer } from '../ui/kit';
import { RechercheEphy } from '../ui/RechercheEphy';

export default function EcranEphy() {
  const { donnees: d } = useStore();
  return (
    <Ecran>
      <RechercheEphy
        onChoisir={(fiche, usage) => {
          const deja = d.produits.find((p) => p.amm === fiche.amm);
          if (deja) {
            informer('Déjà dans vos produits', `${deja.nom} porte ce n° AMM. Dans sa fiche, « Remplir avec E-Phy » met à jour les doses et délais.`);
            router.push(`/produit/${deja.id}`);
          } else {
            choixEphy.fiche = fiche;
            choixEphy.usage = usage;
            router.push('/produit/nouveau');
          }
        }}
      />
    </Ecran>
  );
}
