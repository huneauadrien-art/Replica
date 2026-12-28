import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { compteurActuel, dateValide } from '../../core/carburant';
import { normaliser } from '../../core/factures';
import { fmt } from '../../core/registre';
import type { Entretien } from '../../core/types';
import { aujourdhui, nouvelId, remplacer, useStore } from '../../data/store';
import { Bouton, Champ, ChampNombre, confirmer, Ecran, Ligne, lireNombre, ListeAlertes, Puce, SousTitre, Texte, versTexte } from '../../ui/kit';

const COURANTS = ['Vidange moteur', 'Filtres', 'Graissage', 'Pneus', 'Contrôle du pulvérisateur', 'Contrôle technique', 'Réparation'];

export default function FicheEntretien() {
  const params = useLocalSearchParams<{ id: string; materiel?: string; libelle?: string }>();
  const { donnees: d, modifier } = useStore();
  const nouveau = params.id === 'nouveau';
  const existant = d.entretiens.find((e) => e.id === params.id);
  const materiel = d.materiels.find((m) => m.id === (existant?.materielId ?? params.materiel));
  const [libelle, setLibelle] = useState(existant?.libelle ?? params.libelle ?? '');
  const [date, setDate] = useState(existant?.date ?? aujourdhui());
  const [compteur, setCompteur] = useState(versTexte(existant?.compteur));
  const [cout, setCout] = useState(versTexte(existant?.coutHT));
  const [prochain, setProchain] = useState(versTexte(existant?.prochainCompteur));
  const [prochaineDate, setProchaineDate] = useState(existant?.prochaineDate ?? '');
  const [note, setNote] = useState(existant?.note ?? '');
  const [erreur, setErreur] = useState<string | null>(null);

  if ((!existant && !nouveau) || !materiel) return <Ecran><Texte>Entretien introuvable.</Texte></Ecran>;

  const actuel = compteurActuel(d, materiel);
  // Le même entretien, la fois d'avant : son intervalle donne une idée du prochain.
  const precedent = d.entretiens
    .filter((e) => e.materielId === materiel.id && e.id !== existant?.id && normaliser(e.libelle) === normaliser(libelle) && e.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .pop();
  const intervalle = precedent?.compteur != null && precedent.prochainCompteur != null ? precedent.prochainCompteur - precedent.compteur : undefined;
  const lu = lireNombre(compteur);

  const enregistrer = () => {
    const suivant = prochaineDate.trim();
    if (!libelle.trim()) return setErreur("Indiquez l'entretien fait.");
    if (!dateValide(date.trim())) return setErreur('Date invalide (AAAA-MM-JJ).');
    if (suivant && !dateValide(suivant)) return setErreur('Date de la prochaine fois invalide (AAAA-MM-JJ).');
    const e: Entretien = {
      ...(existant ?? {}),
      id: existant?.id ?? nouvelId(),
      materielId: materiel.id,
      date: date.trim(),
      libelle: libelle.trim(),
      compteur: materiel.compteur ? lu : undefined,
      coutHT: lireNombre(cout),
      prochainCompteur: materiel.compteur ? lireNombre(prochain) : undefined,
      prochaineDate: suivant || undefined,
      note: note.trim() || undefined,
    };
    modifier((x) => ({ ...x, entretiens: remplacer(x.entretiens, e) }));
    router.back();
  };
  const supprimer = async () => {
    if (!existant || !(await confirmer('Supprimer cet entretien ?', '', 'Supprimer'))) return;
    modifier((x) => ({ ...x, entretiens: x.entretiens.filter((e) => e.id !== existant.id) }));
    router.back();
  };

  return (
    <Ecran>
      <Stack.Screen options={{ title: nouveau ? `Entretien · ${materiel.nom}` : existant!.libelle }} />
      <Ligne>
        {COURANTS.map((c) => (
          <Puce key={c} titre={c} actif={libelle === c} onPress={() => setLibelle(c)} />
        ))}
      </Ligne>
      <Champ label="Entretien fait" value={libelle} onChangeText={setLibelle} placeholder="Vidange moteur" aide="Gardez le même nom d'une fois sur l'autre : l'app sait ainsi que le rappel est fait." />
      <Champ label="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} />
      {materiel.compteur && (
        <ChampNombre label={`Compteur (${materiel.compteur})`} valeur={compteur} onChange={setCompteur} aide={actuel != null ? `Dernier relevé : ${fmt(actuel)} ${materiel.compteur}` : undefined} />
      )}
      <ChampNombre label="Coût HT (€)" valeur={cout} onChange={setCout} />
      <Champ label="Note" value={note} onChangeText={setNote} placeholder="Huile, référence du filtre, garage…" />

      <SousTitre>Prochaine fois (rappel)</SousTitre>
      {materiel.compteur && (
        <ChampNombre
          label={`Au compteur (${materiel.compteur})`}
          valeur={prochain}
          onChange={setProchain}
          placeholder={lu != null && intervalle ? versTexte(lu + intervalle) : undefined}
          aide={intervalle ? `La dernière fois : ${fmt(intervalle)} ${materiel.compteur} entre deux.` : undefined}
        />
      )}
      <Champ label="Avant le (AAAA-MM-JJ)" value={prochaineDate} onChangeText={setProchaineDate} />
      {erreur && <ListeAlertes alertes={[{ niveau: 'danger', message: erreur }]} />}
      <Bouton titre="Enregistrer" onPress={enregistrer} />
      {existant && <Bouton titre="Supprimer" variante="danger" onPress={supprimer} />}
    </Ecran>
  );
}
