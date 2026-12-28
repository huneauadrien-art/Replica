import { router } from 'expo-router';
import { useState } from 'react';
import { compteurActuel, echeances, nomType } from '../../core/carburant';
import { fmt } from '../../core/registre';
import { aujourdhui, useStore } from '../../data/store';
import { CarteEcheance } from '../../ui/CarteEcheance';
import { Bouton, Carte, Ecran, Ligne, Puce, SousTitre, Texte, Vide } from '../../ui/kit';

export default function ListeMateriel() {
  const { donnees: d } = useStore();
  const [archives, setArchives] = useState(false);
  const materiels = d.materiels.filter((m) => !!m.archive === archives).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const aFaire = echeances(d, aujourdhui());
  return (
    <Ecran>
      <Bouton titre="＋ Ajouter un matériel" onPress={() => router.push('/materiel/nouveau')} />
      {d.materiels.some((m) => m.archive) && (
        <Ligne>
          <Puce titre="Utilisés" actif={!archives} onPress={() => setArchives(false)} />
          <Puce titre="Archivés" actif={archives} onPress={() => setArchives(true)} />
        </Ligne>
      )}
      {materiels.length === 0 && <Vide titre="Aucun matériel" texte="Ajoutez vos tracteurs, pulvérisateurs et véhicules pour suivre leur carburant et leur entretien." />}
      {materiels.map((m) => {
        const c = compteurActuel(d, m);
        return (
          <Carte key={m.id} onPress={() => router.push(`/materiel/${m.id}`)}>
            <Texte gras>{m.nom}</Texte>
            <Texte doux>{[nomType(m.type), m.immatriculation, m.compteur && c != null && `${fmt(c)} ${m.compteur}`].filter(Boolean).join(' · ')}</Texte>
          </Carte>
        );
      })}
      {!archives && aFaire.length > 0 && <SousTitre>Prochains entretiens</SousTitre>}
      {!archives && aFaire.map((e) => <CarteEcheance key={e.entretien.id} e={e} />)}
    </Ecran>
  );
}
