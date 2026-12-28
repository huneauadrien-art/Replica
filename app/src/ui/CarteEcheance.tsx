import { router } from 'expo-router';
import { View } from 'react-native';
import type { Echeance } from '../core/carburant';
import { Badge, Carte, Ligne, Texte } from './kit';

/** Une échéance d'entretien ; un appui prépare la saisie de l'entretien fait. */
export function CarteEcheance({ e }: { e: Echeance }) {
  return (
    <Carte onPress={() => router.push(`/entretien/nouveau?materiel=${e.materiel.id}&libelle=${encodeURIComponent(e.entretien.libelle)}`)}>
      <Ligne>
        <View style={{ flex: 1 }}>
          <Texte gras>
            {e.entretien.libelle} · {e.materiel.nom}
          </Texte>
          <Texte doux>{e.texte}</Texte>
        </View>
        {e.etat !== 'plus-tard' && <Badge texte={e.etat === 'depassee' ? 'À faire' : 'Bientôt'} ton={e.etat === 'depassee' ? 'danger' : 'attention'} />}
      </Ligne>
    </Carte>
  );
}
