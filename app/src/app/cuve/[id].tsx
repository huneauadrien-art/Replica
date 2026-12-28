import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { cuveUtilisee } from '../../core/carburant';
import type { Cuve } from '../../core/types';
import { aujourdhui, maintenant, nouvelId, remplacer, useStore } from '../../data/store';
import { Bouton, Champ, ChampNombre, confirmer, Ecran, lireNombre, ListeAlertes, Texte, versTexte } from '../../ui/kit';

export default function FicheCuve() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { donnees: d, modifier } = useStore();
  const existante = d.cuves.find((c) => c.id === id);
  const nouvelle = id === 'nouvelle';
  const [nom, setNom] = useState(existante?.nom ?? 'Cuve GNR');
  const [capacite, setCapacite] = useState(versTexte(existante?.capaciteL));
  const [seuil, setSeuil] = useState(versTexte(existante?.seuilL));
  const [niveau, setNiveau] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);

  if (!existante && !nouvelle) return <Ecran><Texte>Cuve introuvable.</Texte></Ecran>;

  const enregistrer = () => {
    const depart = lireNombre(niveau);
    if (!nom.trim()) return setErreur('Donnez un nom à la cuve.');
    if (nouvelle && (depart == null || depart < 0)) return setErreur("Indiquez ce que la cuve contient aujourd'hui (0 si elle est vide).");
    const c: Cuve = { ...(existante ?? {}), id: existante?.id ?? nouvelId(), nom: nom.trim(), capaciteL: lireNombre(capacite), seuilL: lireNombre(seuil) };
    modifier((x) => ({
      ...x,
      cuves: remplacer(x.cuves, c),
      carburant: nouvelle
        ? [...x.carburant, { id: nouvelId(), type: 'jauge', date: aujourdhui(), heure: maintenant(), litres: depart!, cuveId: c.id, note: 'Niveau de départ' }]
        : x.carburant,
    }));
    router.back();
  };
  const retirer = async () => {
    if (!existante) return;
    if (cuveUtilisee(d, existante.id)) modifier((x) => ({ ...x, cuves: remplacer(x.cuves, { ...existante, archive: !existante.archive }) }));
    else if (await confirmer('Supprimer cette cuve ?', '', 'Supprimer')) modifier((x) => ({ ...x, cuves: x.cuves.filter((c) => c.id !== existante.id) }));
    else return;
    router.back();
  };

  return (
    <Ecran>
      <Stack.Screen options={{ title: nouvelle ? 'Nouvelle cuve' : existante!.nom }} />
      <Champ label="Nom" value={nom} onChangeText={setNom} />
      <ChampNombre label="Capacité (L)" valeur={capacite} onChange={setCapacite} />
      <ChampNombre label="Alerte cuve basse (L)" valeur={seuil} onChange={setSeuil} aide="En dessous, l'app vous prévient sur l'Accueil." />
      {nouvelle && <ChampNombre label="Contenu aujourd'hui (L)" valeur={niveau} onChange={setNiveau} aide="À peu près : vous pourrez corriger avec une jauge." />}
      {erreur && <ListeAlertes alertes={[{ niveau: 'danger', message: erreur }]} />}
      <Bouton titre="Enregistrer" onPress={enregistrer} />
      {existante && <Bouton titre={!cuveUtilisee(d, existante.id) ? 'Supprimer' : existante.archive ? 'Désarchiver' : 'Archiver (plus utilisée)'} variante="secondaire" onPress={retirer} />}
    </Ecran>
  );
}
