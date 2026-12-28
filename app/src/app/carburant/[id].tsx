// Saisir ou corriger un plein, une livraison ou une jauge.

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { compteurActuel, controlerCarburant, ID_BROUILLON, niveauCuve, parInstant } from '../../core/carburant';
import { euros } from '../../core/factures';
import { fmt } from '../../core/registre';
import type { Carburant } from '../../core/types';
import { aujourdhui, maintenant, nouvelId, remplacer, useStore } from '../../data/store';
import { Bouton, Champ, ChampNombre, confirmer, Ecran, Ligne, lireNombre, ListeAlertes, Puce, SousTitre, Texte, versTexte } from '../../ui/kit';

const TITRES = { plein: 'Plein', livraison: 'Livraison', jauge: 'Jauge de la cuve' } as const;
const STATION = 'station';

export default function FicheCarburant() {
  const params = useLocalSearchParams<{ id: string; type?: string; materiel?: string }>();
  const { donnees: d, modifier } = useStore();
  const nouveau = params.id === 'nouveau';
  const existant = d.carburant.find((c) => c.id === params.id);
  const type: Carburant['type'] = existant?.type ?? (params.type === 'livraison' || params.type === 'jauge' ? params.type : 'plein');
  // Nouveau plein : on reprend le matériel, la cuve et l'opérateur du dernier.
  const dernier = useMemo(() => d.carburant.filter((c) => c.type === type).sort(parInstant).pop(), [d.carburant, type]);
  const cuves = d.cuves.filter((c) => !c.archive || c.id === existant?.cuveId);
  const materiels = d.materiels.filter((m) => !m.archive || m.id === existant?.materielId).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

  const [cuveId, setCuveId] = useState<string>(() => {
    if (existant) return existant.cuveId ?? STATION;
    if (type === 'plein' && dernier && !dernier.cuveId) return STATION;
    return cuves.find((c) => c.id === dernier?.cuveId)?.id ?? cuves[0]?.id ?? STATION;
  });
  const [materielId, setMaterielId] = useState<string | undefined>(
    () => existant?.materielId ?? materiels.find((m) => m.id === (params.materiel ?? dernier?.materielId))?.id ?? (materiels.length === 1 ? materiels[0].id : undefined),
  );
  const [litres, setLitres] = useState(versTexte(existant?.litres));
  const [compteur, setCompteur] = useState(versTexte(existant?.compteur));
  const [date, setDate] = useState(existant?.date ?? aujourdhui());
  const [heure, setHeure] = useState(existant ? (existant.heure ?? '') : maintenant());
  const [prix, setPrix] = useState(versTexte(existant?.prixL));
  const [fournisseur, setFournisseur] = useState(existant?.fournisseur ?? (type === 'livraison' ? (dernier?.fournisseur ?? '') : ''));
  const [operateur, setOperateur] = useState(existant?.operateur ?? dernier?.operateur ?? '');
  const [note, setNote] = useState(existant?.note ?? '');
  const [tenter, setTenter] = useState(false);

  if (!existant && !nouveau) return <Ecran><Texte>Mouvement introuvable.</Texte></Ecran>;

  const enStation = type === 'plein' && cuveId === STATION;
  const materiel = type === 'plein' ? d.materiels.find((m) => m.id === materielId) : undefined;
  const avecPrix = type === 'livraison' || enStation;
  const mouvement: Carburant = {
    ...(existant ?? {}),
    id: existant?.id ?? ID_BROUILLON,
    type,
    date: date.trim(),
    heure: heure.trim() || undefined,
    litres: lireNombre(litres) ?? NaN,
    cuveId: cuveId === STATION ? undefined : cuveId,
    materielId: materiel?.id,
    compteur: materiel?.compteur ? lireNombre(compteur) : undefined,
    prixL: avecPrix ? lireNombre(prix) : undefined,
    fournisseur: (avecPrix && fournisseur.trim()) || undefined,
    operateur: (type === 'plein' && operateur.trim()) || undefined,
    note: note.trim() || undefined,
  };
  const alertes = controlerCarburant(d, mouvement, aujourdhui());
  const dernierCompteur = materiel && compteurActuel(d, materiel);

  const enregistrer = () => {
    setTenter(true);
    if (alertes.some((a) => a.niveau === 'bloquant')) return;
    modifier((x) => ({ ...x, carburant: remplacer(x.carburant, { ...mouvement, id: existant?.id ?? nouvelId() }) }));
    router.back();
  };
  const supprimer = async () => {
    if (!existant || !(await confirmer('Supprimer ce mouvement ?', 'Le niveau de la cuve sera recalculé.', 'Supprimer'))) return;
    modifier((x) => ({ ...x, carburant: x.carburant.filter((c) => c.id !== existant.id) }));
    router.back();
  };

  return (
    <Ecran>
      <Stack.Screen options={{ title: TITRES[type] }} />

      {type === 'plein' && (
        <>
          <SousTitre>Matériel</SousTitre>
          <Ligne>
            {materiels.map((m) => (
              <Puce key={m.id} titre={m.nom} actif={m.id === materielId} onPress={() => setMaterielId(m.id)} />
            ))}
          </Ligne>
          {materiels.length === 0 && <Texte doux>Ajoutez d'abord votre tracteur ou votre véhicule.</Texte>}
          {nouveau && <Bouton titre="＋ Ajouter un matériel" variante="secondaire" onPress={() => router.push('/materiel/nouveau')} />}
        </>
      )}

      {type === 'jauge' && <Texte doux>Notez le niveau mesuré dans la cuve. Il remplace le niveau calculé par l'app.</Texte>}
      {(type === 'plein' || cuves.length > 1) && (
        <>
          <SousTitre>{type === 'plein' ? 'Où ?' : 'Cuve'}</SousTitre>
          <Ligne>
            {cuves.map((c) => (
              <Puce key={c.id} titre={c.nom} actif={c.id === cuveId} onPress={() => setCuveId(c.id)} />
            ))}
            {type === 'plein' && <Puce titre="En station" actif={cuveId === STATION} onPress={() => setCuveId(STATION)} />}
          </Ligne>
        </>
      )}

      <ChampNombre
        label={type === 'jauge' ? 'Niveau mesuré (L)' : 'Litres'}
        valeur={litres}
        onChange={setLitres}
        aide={cuveId !== STATION ? `Niveau calculé${existant ? ' sans ce mouvement' : ''} : ${fmt(niveauCuve(d, cuveId, existant?.id), 0)} L` : undefined}
      />
      {materiel?.compteur && (
        <ChampNombre
          label={`Compteur (${materiel.compteur})`}
          valeur={compteur}
          onChange={setCompteur}
          aide={`${dernierCompteur != null ? `Dernier relevé : ${fmt(dernierCompteur)} ${materiel.compteur}. ` : ''}Faites le plein complet pour une consommation juste.`}
        />
      )}
      {avecPrix && (
        <>
          <ChampNombre label="Prix HT par litre (€)" valeur={prix} onChange={setPrix} aide="Facultatif : sert au coût de chaque matériel." />
          {mouvement.prixL != null && mouvement.litres > 0 && <Texte doux>Total : {euros(mouvement.prixL * mouvement.litres)} HT</Texte>}
          <Champ label={type === 'livraison' ? 'Fournisseur' : 'Station'} value={fournisseur} onChangeText={setFournisseur} />
        </>
      )}
      <Ligne>
        <View style={{ flex: 1 }}>
          <Champ label="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} />
        </View>
        <View style={{ flex: 1 }}>
          <Champ label="Heure (HH:MM)" value={heure} onChangeText={setHeure} />
        </View>
      </Ligne>
      {type === 'plein' && <Champ label="Opérateur" value={operateur} onChangeText={setOperateur} />}
      <Champ label="Note" value={note} onChangeText={setNote} />

      <ListeAlertes alertes={tenter ? alertes : alertes.filter((a) => a.niveau !== 'bloquant')} />
      <Bouton titre="Enregistrer" onPress={enregistrer} />
      {existant && <Bouton titre="Supprimer" variante="danger" onPress={supprimer} />}
    </Ecran>
  );
}
