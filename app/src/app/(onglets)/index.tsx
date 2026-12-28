import { router } from 'expo-router';
import { View } from 'react-native';
import { fmt, nomsParcelles, quantitesUtilisees, stockActuel, stockBas, surfaceTraitee } from '../../core/registre';
import { iftCampagne, totalIft } from '../../core/ift';
import { pluieDepuis } from '../../core/meteo';
import { echeances } from '../../core/carburant';
import { useMeteo } from '../../data/meteo';
import { aujourdhui, useStore } from '../../data/store';
import { CarteMeteo } from '../../ui/CarteMeteo';
import { CarteEcheance } from '../../ui/CarteEcheance';
import { Jauge } from '../../ui/Jauge';
import { Badge, Bouton, Carte, Ecran, Ligne, SousTitre, Texte, Titre, Vide } from '../../ui/kit';

export default function Accueil() {
  const { donnees: d, pret, synchro } = useStore();
  const { meteo, horsLigne } = useMeteo();
  if (!pret) return null;

  const annee = new Date().getFullYear();
  const parcelles = d.parcelles.filter((p) => !p.archivee);
  const surface = parcelles.reduce((s, p) => s + p.surfaceHa, 0);
  const traitementsAnnee = d.traitements.filter((t) => t.date.startsWith(String(annee)));
  const bas = d.produits.filter((p) => !p.archive && stockBas(d, p));
  const derniers = [...d.traitements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  const nas = (
    <Carte onPress={() => router.push('/reglages')}>
      <Ligne>
        <View style={{ flex: 1 }}>
          <Texte gras>Serveur NAS</Texte>
          <Texte doux>
            {!synchro.serveur
              ? 'Non relié : les données restent sur ce téléphone.'
              : synchro.dernier?.ok === false
                ? `Hors ligne · ${synchro.enAttente} modification(s) en attente`
                : synchro.enAttente > 0
                  ? `${synchro.enAttente} modification(s) à envoyer`
                  : 'Synchronisé'}
          </Texte>
        </View>
        <Badge texte={synchro.serveur ? (synchro.dernier?.ok === false ? 'Hors ligne' : 'Relié') : 'Configurer'} ton={synchro.serveur ? (synchro.dernier?.ok === false ? 'attention' : 'ok') : 'neutre'} />
      </Ligne>
    </Carte>
  );

  const cuves = d.cuves.filter((c) => !c.archive);
  const urgents = echeances(d, aujourdhui()).filter((e) => e.etat !== 'plus-tard');
  const ferme = (
    <>
      <Carte onPress={() => router.push('/carburant')}>
        <SousTitre>⛽ Carburant</SousTitre>
        {cuves.length === 0 ? <Texte doux>Cuve de GNR, pleins et consommation.</Texte> : cuves.map((c) => <Jauge key={c.id} cuve={c} />)}
      </Carte>
      {cuves.length > 0 && <Bouton titre="⛽ Faire un plein" variante="secondaire" onPress={() => router.push('/carburant/nouveau?type=plein')} />}
      <Carte onPress={() => router.push('/materiel')}>
        <SousTitre>🚜 Matériel</SousTitre>
        <Texte doux>{d.materiels.length === 0 ? 'Tracteurs, pulvérisateurs, véhicules et leur entretien.' : `${d.materiels.filter((m) => !m.archive).length} matériel(s) · entretien et coûts`}</Texte>
      </Carte>
      {urgents.map((e) => (
        <CarteEcheance key={e.entretien.id} e={e} />
      ))}
    </>
  );

  if (parcelles.length === 0)
    return (
      <Ecran>
        <Titre>Bienvenue</Titre>
        <Vide titre="Commencez par vos parcelles" texte="Importez le fichier .zip de votre déclaration PAC (Telepac). Pas besoin de le dézipper.">
          <View style={{ gap: 10, alignSelf: 'stretch' }}>
            <Bouton titre="Importer le fichier PAC" onPress={() => router.push('/import')} />
            <Bouton titre="Ajouter une parcelle à la main" variante="secondaire" onPress={() => router.push('/parcelle/nouvelle')} />
          </View>
        </Vide>
        <CarteMeteo meteo={meteo} horsLigne={horsLigne} />
        {ferme}
        {nas}
      </Ecran>
    );

  return (
    <Ecran>
      <Bouton titre="＋ Nouveau traitement" onPress={() => router.push('/traitement/nouveau')} />
      <CarteMeteo meteo={meteo} horsLigne={horsLigne} />

      <Carte onPress={() => router.push(`/ift?annee=${annee}`)}>
        <SousTitre>Campagne {annee}</SousTitre>
        <Texte>
          {parcelles.length} parcelle(s) · {fmt(surface)} ha
        </Texte>
        <Texte>
          {traitementsAnnee.length} traitement(s) · {fmt(traitementsAnnee.reduce((s, t) => s + surfaceTraitee(t), 0))} ha traités
        </Texte>
        {iftCampagne(d, annee).cultures.map((c) => (
          <Texte key={c.culture} doux>
            IFT {c.culture.toLowerCase()} : {fmt(totalIft(c.ift))}
            {c.ift.biocontrole > 0 ? ` (+ ${fmt(c.ift.biocontrole)} biocontrôle)` : ''}
          </Texte>
        ))}
      </Carte>

      {ferme}

      {bas.length > 0 && (
        <Carte onPress={() => router.push('/stock')}>
          <SousTitre>Stock bas</SousTitre>
          {bas.map((p) => (
            <Texte key={p.id}>
              {p.nom} : {fmt(stockActuel(d, p.id))} {p.unite}
            </Texte>
          ))}
        </Carte>
      )}

      {derniers.length > 0 && <SousTitre>Derniers traitements</SousTitre>}
      {derniers.map((t) => (
        <Carte key={t.id} onPress={() => router.push(`/traitement/${t.id}`)}>
          <Texte gras>
            {t.date} · {nomsParcelles(d, t)}
          </Texte>
          <Texte doux>
            {[...quantitesUtilisees(t)]
              .map(([id, q]) => {
                const p = d.produits.find((x) => x.id === id);
                return `${p?.nom ?? '?'} ${fmt(q)} ${p?.unite ?? ''}`;
              })
              .join(' · ')}
          </Texte>
          {t.cible ? <Badge texte={t.cible} /> : null}
          {meteo?.configuree && t.date < aujourdhui() && <PluieDepuis meteo={meteo.pluieParJour} date={t.date} />}
        </Carte>
      ))}

      {nas}
    </Ecran>
  );
}

/** Pluie tombée depuis le traitement (pour juger du lessivage), d'après les relevés du NAS. */
function PluieDepuis({ meteo, date }: { meteo: Record<string, number>; date: string }) {
  const { mm, joursManquants } = pluieDepuis(meteo, date, aujourdhui());
  const jours = Math.round((Date.parse(aujourdhui()) - Date.parse(date)) / 86400000);
  if (joursManquants >= jours) return null;
  return (
    <Texte doux>
      🌧 {fmt(mm, 1)} mm de pluie depuis{joursManquants > 0 ? ` (${joursManquants} jour(s) sans relevé)` : ''}
    </Texte>
  );
}
