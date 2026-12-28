// Cuve de GNR : niveau, pleins, livraisons, bilan de l'année et export.

import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { anneesCarburant, bilanCuves, bilanMateriel, carburantCsv, libelleMouvement, parInstant, uniteConso } from '../../core/carburant';
import { euros } from '../../core/factures';
import { fmt } from '../../core/registre';
import { partagerTexte } from '../../data/fichiers';
import { useStore } from '../../data/store';
import { Bouton, Carte, Ecran, informer, Ligne, Puce, SousTitre, Texte, Vide } from '../../ui/kit';
import { Jauge } from '../../ui/Jauge';

const MAX_JOURNAL = 40;

export default function EcranCarburant() {
  const { donnees: d } = useStore();
  const courante = new Date().getFullYear();
  const [annee, setAnnee] = useState(courante);
  const [tout, setTout] = useState(false);
  const cuves = d.cuves.filter((c) => !c.archive);
  const journal = d.carburant.filter((c) => c.date.startsWith(`${annee}-`)).sort((a, b) => parInstant(b, a));
  const total = bilanCuves(d, annee);
  const bilans = d.materiels.map((m) => bilanMateriel(d, m, annee)).filter((b) => b.litres > 0).sort((a, b) => b.litres - a.litres);
  const exporter = () => partagerTexte(`carburant-${annee}.csv`, carburantCsv(d, annee), 'text/csv').catch((e) => informer("L'export n'a pas marché", (e as Error).message));

  return (
    <Ecran>
      <Bouton titre="⛽ Plein d'un matériel" onPress={() => router.push('/carburant/nouveau?type=plein')} />
      {cuves.length === 0 ? (
        <Vide titre="Ajoutez votre cuve" texte="Indiquez ce qu'elle contient aujourd'hui : chaque livraison la remplit, chaque plein la vide.">
          <Bouton titre="＋ Ajouter une cuve" onPress={() => router.push('/cuve/nouvelle')} />
        </Vide>
      ) : (
        <>
          <Ligne>
            <View style={{ flex: 1 }}>
              <Bouton titre="Livraison" variante="secondaire" onPress={() => router.push('/carburant/nouveau?type=livraison')} />
            </View>
            <View style={{ flex: 1 }}>
              <Bouton titre="Jauge" variante="secondaire" onPress={() => router.push('/carburant/nouveau?type=jauge')} />
            </View>
          </Ligne>
          {cuves.map((c) => (
            <Carte key={c.id} onPress={() => router.push(`/cuve/${c.id}`)}>
              <Jauge cuve={c} />
            </Carte>
          ))}
        </>
      )}

      <Ligne>
        {anneesCarburant(d, courante).map((a) => (
          <Puce key={a} titre={String(a)} actif={a === annee} onPress={() => setAnnee(a)} />
        ))}
      </Ligne>
      {journal.length === 0 ? (
        <Texte doux>Aucun mouvement en {annee}.</Texte>
      ) : (
        <>
          <Carte>
            <Texte gras>Année {annee}</Texte>
            <Texte>Livré : {fmt(total.livres, 0)} L</Texte>
            <Texte>Pleins à la cuve : {fmt(total.pleinsCuve, 0)} L</Texte>
            {total.pleinsStation > 0 && <Texte>Pleins en station : {fmt(total.pleinsStation, 0)} L</Texte>}
          </Carte>
          {bilans.length > 0 && <SousTitre>Par matériel</SousTitre>}
          {bilans.map((b) => (
            <Carte key={b.materiel.id} onPress={() => router.push(`/materiel/${b.materiel.id}`)}>
              <Ligne>
                <View style={{ flex: 1 }}>
                  <Texte gras>{b.materiel.nom}</Texte>
                  <Texte doux>
                    {[b.conso != null && `${fmt(b.conso, 1)} ${uniteConso(b.materiel)}`, b.coutCarburant > 0 && `${euros(b.coutCarburant)} HT`].filter(Boolean).join(' · ') || 'consommation : notez le compteur à chaque plein'}
                  </Texte>
                </View>
                <Texte gras>{fmt(b.litres, 0)} L</Texte>
              </Ligne>
            </Carte>
          ))}
          <Bouton titre="Exporter le journal (Excel / CSV)" variante="secondaire" onPress={exporter} />
          <SousTitre>Journal</SousTitre>
          {(tout ? journal : journal.slice(0, MAX_JOURNAL)).map((c) => (
            <Carte key={c.id} onPress={() => router.push(`/carburant/${c.id}`)}>
              <Ligne>
                <View style={{ flex: 1 }}>
                  <Texte gras>{libelleMouvement(d, c)}</Texte>
                  <Texte doux>{[c.date, c.heure, c.fournisseur, c.operateur].filter(Boolean).join(' · ')}</Texte>
                </View>
                <Texte gras>
                  {c.type === 'livraison' ? '+' : c.type === 'jauge' ? '= ' : c.cuveId ? '−' : ''}
                  {fmt(c.litres)} L
                </Texte>
              </Ligne>
            </Carte>
          ))}
          {!tout && journal.length > MAX_JOURNAL && <Bouton titre={`Voir les ${journal.length} mouvements`} variante="secondaire" onPress={() => setTout(true)} />}
        </>
      )}
    </Ecran>
  );
}
