import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { anneesCarburant, bilanMateriel, compteurActuel, echeances, materielUtilise, parInstant, TYPES_MATERIEL, uniteConso } from '../../core/carburant';
import { euros } from '../../core/factures';
import { fmt } from '../../core/registre';
import type { Materiel, TypeMateriel } from '../../core/types';
import { aujourdhui, nouvelId, remplacer, useStore } from '../../data/store';
import { CarteEcheance } from '../../ui/CarteEcheance';
import { Bouton, Carte, Champ, ChampNombre, confirmer, Ecran, Ligne, lireNombre, ListeAlertes, Puce, SousTitre, Texte, versTexte } from '../../ui/kit';

const COMPTEURS = [
  { valeur: 'h', nom: 'Heures' },
  { valeur: 'km', nom: 'Kilomètres' },
  { valeur: undefined, nom: 'Pas de compteur' },
] as const;

export default function FicheMateriel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, modifier } = useStore();
  const existant = d.materiels.find((m) => m.id === id);
  const nouveau = id === 'nouveau';
  const [nom, setNom] = useState(existant?.nom ?? '');
  const [type, setType] = useState<TypeMateriel>(existant?.type ?? 'tracteur');
  const [compteur, setCompteur] = useState<Materiel['compteur']>(existant ? existant.compteur : 'h');
  const [initial, setInitial] = useState(versTexte(existant?.compteurInitial));
  const [immat, setImmat] = useState(existant?.immatriculation ?? '');
  const [notes, setNotes] = useState(existant?.notes ?? '');
  const [modifie, setModifie] = useState(nouveau);
  const [erreur, setErreur] = useState<string | null>(null);

  if (!existant && !nouveau) return <Ecran><Texte>Matériel introuvable.</Texte></Ecran>;

  const enregistrer = () => {
    if (!nom.trim()) return setErreur('Donnez un nom au matériel.');
    const m: Materiel = {
      ...(existant ?? {}),
      id: existant?.id ?? nouvelId(),
      nom: nom.trim(),
      type,
      compteur,
      compteurInitial: compteur ? lireNombre(initial) : undefined,
      immatriculation: immat.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    modifier((x) => ({ ...x, materiels: remplacer(x.materiels, m) }));
    if (nouveau) router.back();
    else setModifie(false);
  };
  const retirer = async () => {
    if (!existant) return;
    if (materielUtilise(d, existant.id)) modifier((x) => ({ ...x, materiels: remplacer(x.materiels, { ...existant, archive: !existant.archive }) }));
    else if (await confirmer('Supprimer ce matériel ?', '', 'Supprimer')) modifier((x) => ({ ...x, materiels: x.materiels.filter((m) => m.id !== existant.id) }));
    else return;
    router.back();
  };
  const choisirType = (t: TypeMateriel) => {
    setType(t);
    if (nouveau) setCompteur(t === 'vehicule' ? 'km' : t === 'tracteur' || t === 'enjambeur' ? 'h' : undefined);
  };

  return (
    <Ecran>
      <Stack.Screen options={{ title: nouveau ? 'Nouveau matériel' : existant!.nom }} />
      {existant && !modifie && <Suivi m={existant} />}
      {modifie ? (
        <>
          <Champ label="Nom" value={nom} onChangeText={setNom} placeholder="Tracteur vigneron" />
          <Texte doux>Type</Texte>
          <Ligne>
            {TYPES_MATERIEL.map((t) => (
              <Puce key={t.valeur} titre={t.nom} actif={type === t.valeur} onPress={() => choisirType(t.valeur)} />
            ))}
          </Ligne>
          <Texte doux>Compteur</Texte>
          <Ligne>
            {COMPTEURS.map((c) => (
              <Puce key={c.nom} titre={c.nom} actif={compteur === c.valeur} onPress={() => setCompteur(c.valeur)} />
            ))}
          </Ligne>
          {compteur && <ChampNombre label={`Compteur au départ (${compteur})`} valeur={initial} onChange={setInitial} aide="Ce qu'affiche le compteur aujourd'hui." />}
          <Champ label="Immatriculation" value={immat} onChangeText={setImmat} autoCapitalize="characters" />
          <Champ label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Marque, modèle, huile, références de filtres…" />
          {erreur && <ListeAlertes alertes={[{ niveau: 'danger', message: erreur }]} />}
          <Bouton titre="Enregistrer" onPress={enregistrer} />
        </>
      ) : (
        <Bouton titre="Modifier la fiche" variante="secondaire" onPress={() => setModifie(true)} />
      )}
      {existant && <Bouton titre={!materielUtilise(d, existant.id) ? 'Supprimer' : existant.archive ? 'Désarchiver' : 'Archiver (plus utilisé)'} variante="secondaire" onPress={retirer} />}
    </Ecran>
  );
}

function Suivi({ m }: { m: Materiel }) {
  const { donnees: d } = useStore();
  const courante = new Date().getFullYear();
  const [annee, setAnnee] = useState(courante);
  const b = bilanMateriel(d, m, annee);
  const actuel = compteurActuel(d, m);
  const aFaire = echeances(d, aujourdhui()).filter((e) => e.materiel.id === m.id);
  const pleins = d.carburant.filter((c) => c.materielId === m.id && c.date.startsWith(`${annee}-`)).sort((a, c) => parInstant(c, a));
  const entretiens = d.entretiens.filter((e) => e.materielId === m.id).sort((a, c) => c.date.localeCompare(a.date));
  return (
    <>
      <Ligne>
        <View style={{ flex: 1 }}>
          <Bouton titre="⛽ Plein" onPress={() => router.push(`/carburant/nouveau?type=plein&materiel=${m.id}`)} />
        </View>
        <View style={{ flex: 1 }}>
          <Bouton titre="🔧 Entretien" onPress={() => router.push(`/entretien/nouveau?materiel=${m.id}`)} />
        </View>
      </Ligne>
      {(m.immatriculation || m.notes || (m.compteur && actuel != null)) && (
        <Carte>
          {m.compteur && actuel != null && <Texte gras>{`Compteur : ${fmt(actuel)} ${m.compteur}`}</Texte>}
          {m.immatriculation && <Texte>{m.immatriculation}</Texte>}
          {m.notes && <Texte doux>{m.notes}</Texte>}
        </Carte>
      )}
      {aFaire.length > 0 && <SousTitre>Prochains entretiens</SousTitre>}
      {aFaire.map((e) => (
        <CarteEcheance key={e.entretien.id} e={e} />
      ))}

      <SousTitre>Bilan</SousTitre>
      <Ligne>
        {[...new Set([...anneesCarburant(d, courante), ...entretiens.map((e) => Number(e.date.slice(0, 4)))])].sort((a, c) => c - a).map((a) => (
          <Puce key={a} titre={String(a)} actif={a === annee} onPress={() => setAnnee(a)} />
        ))}
      </Ligne>
      <Carte>
        <Texte>
          Carburant : {fmt(b.litres, 0)} L{b.coutCarburant > 0 ? ` · ${euros(b.coutCarburant)} HT` : ''}
        </Texte>
        {b.litresSansPrix > 0 && <Texte doux>{fmt(b.litresSansPrix, 0)} L sans prix connu, non comptés dans le coût.</Texte>}
        {b.conso != null ? (
          <Texte>
            Consommation : {fmt(b.conso, 1)} {uniteConso(m)} (sur {fmt(b.usage!)} {m.compteur})
          </Texte>
        ) : (
          m.compteur && <Texte doux>Consommation : il faut deux pleins avec le compteur noté.</Texte>
        )}
        <Texte>Entretien : {euros(b.coutEntretien)} HT</Texte>
      </Carte>
      {pleins.length > 0 && <SousTitre>Pleins {annee}</SousTitre>}
      {pleins.map((c) => (
        <Carte key={c.id} onPress={() => router.push(`/carburant/${c.id}`)}>
          <Ligne>
            <View style={{ flex: 1 }}>
              <Texte>{[c.date, !c.cuveId && 'en station', c.compteur != null && `${fmt(c.compteur)} ${m.compteur ?? ''}`].filter(Boolean).join(' · ')}</Texte>
            </View>
            <Texte gras>{fmt(c.litres)} L</Texte>
          </Ligne>
        </Carte>
      ))}
      {entretiens.length > 0 && <SousTitre>Entretiens faits</SousTitre>}
      {entretiens.map((e) => (
        <Carte key={e.id} onPress={() => router.push(`/entretien/${e.id}`)}>
          <Ligne>
            <View style={{ flex: 1 }}>
              <Texte gras>{e.libelle}</Texte>
              <Texte doux>{[e.date, e.compteur != null && `${fmt(e.compteur)} ${m.compteur ?? ''}`, e.note].filter(Boolean).join(' · ')}</Texte>
            </View>
            {e.coutHT != null && <Texte>{euros(e.coutHT)}</Texte>}
          </Ligne>
        </Carte>
      ))}
    </>
  );
}
