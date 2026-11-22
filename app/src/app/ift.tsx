// IFT de la campagne : par culture puis par parcelle, avec les produits à compléter.

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { FAMILLES, iftCampagne, iftCsv, totalIft, type Ift } from '../core/ift';
import { fmt } from '../core/registre';
import { partagerTexte } from '../data/fichiers';
import { remplacer, useStore } from '../data/store';
import { Badge, Bouton, Carte, Ecran, informer, Ligne, Puce, SousTitre, Texte, Vide } from '../ui/kit';

function Detail({ ift }: { ift: Ift }) {
  return (
    <Texte doux>
      {[`hors herbicides ${fmt(ift.horsHerbicide)}`, `herbicides ${fmt(ift.herbicide)}`, ift.biocontrole > 0 && `biocontrôle ${fmt(ift.biocontrole)}`].filter(Boolean).join(' · ')}
    </Texte>
  );
}

export default function EcranIft() {
  const { donnees: d, modifier } = useStore();
  const params = useLocalSearchParams<{ annee?: string }>();
  const anneeCourante = new Date().getFullYear();
  const annees = [...new Set([anneeCourante, ...d.traitements.map((t) => Number(t.date.slice(0, 4)))])].filter((a) => a > 1900).sort((a, b) => b - a);
  const [annee, setAnnee] = useState(Number(params.annee) || anneeCourante);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const { cultures, aCompleter } = iftCampagne(d, annee);

  const exporter = () =>
    partagerTexte(`ift-${annee}.csv`, iftCsv(cultures, annee), 'text/csv').catch((e) => informer("L'export n'a pas marché", (e as Error).message));

  return (
    <Ecran>
      <Ligne>
        {annees.map((a) => (
          <Puce key={a} titre={String(a)} actif={a === annee} onPress={() => setAnnee(a)} />
        ))}
      </Ligne>

      {cultures.length === 0 && <Vide titre={`Pas de traitement en ${annee}`} texte="L'IFT se calcule à partir des traitements enregistrés." />}

      {aCompleter.length > 0 && (
        <Carte>
          <SousTitre>Produits à compléter</SousTitre>
          <Texte doux>
            Sans type, un produit compte dans « hors herbicides ». Sans dose de référence, chaque passage compte pour 1. Touchez le type, ou ouvrez le produit pour
            la dose.
          </Texte>
          {aCompleter.map(({ produit: p, sansDose, sansFamille }) => (
            <View key={p.id} style={{ gap: 6, paddingTop: 8 }}>
              <Ligne>
                <View style={{ flex: 1 }}>
                  <Texte gras>{p.nom}</Texte>
                </View>
                {sansDose && <Badge texte="Dose de réf. ?" ton="attention" />}
              </Ligne>
              {sansFamille && (
                <Ligne>
                  {FAMILLES.map((f) => (
                    <Puce key={f.valeur} titre={f.nom} actif={false} onPress={() => modifier((x) => ({ ...x, produits: remplacer(x.produits, { ...p, famille: f.valeur }) }))} />
                  ))}
                </Ligne>
              )}
              {sansDose && <Bouton titre="Ouvrir le produit" variante="secondaire" onPress={() => router.push(`/produit/${p.id}`)} />}
            </View>
          ))}
        </Carte>
      )}

      {cultures.map((c) => (
        <View key={c.culture} style={{ gap: 8 }}>
          <Carte onPress={() => setOuverte(ouverte === c.culture ? null : c.culture)}>
            <Ligne>
              <View style={{ flex: 1 }}>
                <SousTitre>{c.culture}</SousTitre>
                <Texte doux>{fmt(c.surfaceHa)} ha</Texte>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Texte doux>IFT total</Texte>
                <Texte gras>{fmt(totalIft(c.ift))}</Texte>
              </View>
            </Ligne>
            <Detail ift={c.ift} />
            <Texte doux>{ouverte === c.culture ? 'Masquer les parcelles ˄' : `Voir les ${c.parcelles.length} parcelle(s) ˅`}</Texte>
          </Carte>
          {ouverte === c.culture &&
            c.parcelles.map((x) => (
              <Carte key={x.parcelle.id} onPress={() => router.push(`/parcelle/${x.parcelle.id}`)}>
                <Ligne>
                  <View style={{ flex: 1 }}>
                    <Texte gras>{x.parcelle.nom}</Texte>
                    <Texte doux>
                      {fmt(x.parcelle.surfaceHa)} ha · {x.passages} passage(s)
                    </Texte>
                  </View>
                  <Texte gras>{fmt(totalIft(x.ift))}</Texte>
                </Ligne>
                {x.passages > 0 && <Detail ift={x.ift} />}
              </Carte>
            ))}
        </View>
      ))}

      {cultures.length > 0 && <Bouton titre="Exporter (Excel / CSV)" variante="secondaire" onPress={exporter} />}

      <Texte doux>
        IFT = dose appliquée ÷ dose de référence × part de la parcelle traitée, additionné sur la campagne. L'IFT d'une culture est la moyenne des parcelles pondérée
        par leur surface. Le biocontrôle est compté à part et n'entre pas dans le total ; les adjuvants ne comptent pas.
      </Texte>
    </Ecran>
  );
}
