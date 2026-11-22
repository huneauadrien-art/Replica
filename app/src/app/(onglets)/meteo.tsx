// Onglet Météo : tout ce que donne la station (conditions actuelles, courbes des dernières
// heures, pluie par jour) et un avis simple « peut-on traiter maintenant ? ».

import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { directionEnLettres, jourDe, type Releve } from '../../core/meteo';
import { fmt, VENT_MAX_KMH } from '../../core/registre';
import { useMeteo } from '../../data/meteo';
import { useStore } from '../../data/store';
import { ilYa } from '../../ui/CarteMeteo';
import { BarresParJour, Courbes, type Point } from '../../ui/Graphiques';
import { Badge, Carte, couleurs, Ligne, SousTitre, Texte, Titre, Vide } from '../../ui/kit';

const points = (releves: Releve[], champ: keyof Releve): Point[] =>
  releves.filter((r) => typeof r[champ] === 'number').map((r) => ({ t: r.t, v: r[champ] as number }));

function Mesure({ nom, valeur }: { nom: string; valeur?: string }) {
  if (!valeur) return null;
  return (
    <View style={{ width: '50%', paddingVertical: 6, paddingRight: 8 }}>
      <Texte doux>{nom}</Texte>
      <Texte gras>{valeur}</Texte>
    </View>
  );
}

const val = (n: number | undefined, unite: string, d = 0) => (n == null ? undefined : `${fmt(n, d)} ${unite}`);

function tendance(h?: number) {
  if (h == null) return '';
  if (h > 0.5) return ' ↗';
  if (h < -0.5) return ' ↘';
  return ' →';
}

export default function OngletMeteo() {
  const { synchro } = useStore();
  const { meteo, actualiser, horsLigne } = useMeteo();
  const [charge, setCharge] = useState(false);

  const rafraichir = async () => {
    setCharge(true);
    await actualiser();
    setCharge(false);
  };

  if (!synchro.serveur)
    return (
      <View style={{ flex: 1, backgroundColor: couleurs.fond, padding: 16 }}>
        <Vide titre="Station météo" texte="La météo vient du NAS : reliez d'abord ce téléphone au serveur NAS (Accueil › Serveur NAS)." />
      </View>
    );

  const a = meteo?.actuel;
  const releves = meteo?.releves ?? [];
  const maintenant = Date.now() / 1000;
  const ancien = !a || maintenant - a.t > 40 * 60;
  const ventFort = a?.ventKmh != null && a.ventKmh > VENT_MAX_KMH;
  const rafalesFortes = a?.rafaleKmh != null && a.rafaleKmh > VENT_MAX_KMH * 1.5;
  const pleut = !!a?.intensitePluieMmH;

  // Pluie des 30 derniers jours (jours sans relevé laissés à vide).
  const jours: { jour: string; v: number }[] = [];
  const parJour = meteo?.pluieParJour ?? {};
  const premierJour = Object.keys(parJour).sort()[0];
  for (let i = 29; i >= 0; i--) {
    const j = jourDe(maintenant - i * 86400);
    if (premierJour && j >= premierJour) jours.push({ jour: j, v: parJour[j] ?? 0 });
  }
  const total30 = jours.reduce((s, j) => s + j.v, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: couleurs.fond }}
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={charge} onRefresh={rafraichir} />}
    >
      <View>
        <Titre>{meteo?.station ?? 'Station météo'}</Titre>
        <Texte doux>
          {a ? `Relevé ${ilYa(a.t)} · ${a.source === 'local' ? 'boîtier en direct' : 'via WeatherLink (internet)'}` : 'Aucun relevé pour l’instant.'}
          {horsLigne ? ' · NAS injoignable, dernières valeurs connues' : ''}
        </Texte>
      </View>

      {meteo && !meteo.configuree && (
        <Carte>
          <Texte>La station n'est pas encore reliée au NAS : voir le guide nas/README.md (clé WeatherLink ou adresse du boîtier).</Texte>
        </Carte>
      )}
      {meteo?.erreur && (
        <Carte>
          <Texte>⚠️ {meteo.erreur}</Texte>
        </Carte>
      )}

      {a && (
        <Carte>
          <Ligne>
            <View style={{ flex: 1 }}>
              <SousTitre>Traiter maintenant ?</SousTitre>
            </View>
            {ancien ? (
              <Badge texte="Relevé trop ancien" ton="attention" />
            ) : ventFort || pleut ? (
              <Badge texte="Non" ton="danger" />
            ) : rafalesFortes ? (
              <Badge texte="Prudence" ton="attention" />
            ) : (
              <Badge texte="Oui" ton="ok" />
            )}
          </Ligne>
          <Texte doux>
            {ancien
              ? 'Pas de relevé récent : vérifiez le vent sur place.'
              : [
                  ventFort ? `Vent moyen ${fmt(a.ventKmh!, 0)} km/h, au-dessus de ${VENT_MAX_KMH} km/h (3 Beaufort).` : `Vent moyen ${fmt(a.ventKmh ?? 0, 0)} km/h, sous ${VENT_MAX_KMH} km/h.`,
                  rafalesFortes && !ventFort ? `Rafales à ${fmt(a.rafaleKmh!, 0)} km/h.` : '',
                  pleut ? `Il pleut (${fmt(a.intensitePluieMmH!, 1)} mm/h).` : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
          </Texte>
        </Carte>
      )}

      {a && (
        <Carte>
          <Ligne>
            <Titre>{a.tempC != null ? `${fmt(a.tempC, 1)} °C` : '—'}</Titre>
            {a.ressentiC != null && <Texte doux>ressenti {fmt(a.ressentiC, 1)} °C</Texte>}
          </Ligne>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Mesure nom="Vent moyen (10 min)" valeur={a.ventKmh != null ? `${fmt(a.ventKmh, 0)} km/h ${directionEnLettres(a.ventDirection)}` : undefined} />
            <Mesure nom="Rafales" valeur={val(a.rafaleKmh, 'km/h')} />
            <Mesure nom="Humidité" valeur={val(a.humidite, '%')} />
            <Mesure nom="Point de rosée" valeur={val(a.pointRoseeC, '°C', 1)} />
            <Mesure nom="Pression" valeur={a.pressionHpa != null ? `${fmt(a.pressionHpa, 0)} hPa${tendance(a.tendancePressionHpa)}` : undefined} />
            <Mesure nom="Tendance (3 h)" valeur={a.tendancePressionHpa != null ? `${a.tendancePressionHpa > 0 ? '+' : ''}${fmt(a.tendancePressionHpa, 1)} hPa` : undefined} />
            <Mesure nom="Rayonnement solaire" valeur={val(a.rayonnementWm2, 'W/m²')} />
            <Mesure nom="Indice UV" valeur={val(a.uv, '', 1)} />
          </View>
        </Carte>
      )}

      {a && (
        <Carte>
          <SousTitre>Pluie</SousTitre>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Mesure nom="Aujourd'hui" valeur={val(a.pluieJourMm, 'mm', 1)} />
            <Mesure nom="Dernières 24 h" valeur={val(a.pluie24hMm, 'mm', 1)} />
            <Mesure nom="Intensité" valeur={val(a.intensitePluieMmH, 'mm/h', 1)} />
            <Mesure nom="Averse en cours" valeur={a.pluieAverseMm ? val(a.pluieAverseMm, 'mm', 1) : undefined} />
            <Mesure nom="Ce mois" valeur={val(a.pluieMoisMm, 'mm', 1)} />
            <Mesure nom="Cette année" valeur={val(a.pluieAnneeMm, 'mm', 0)} />
          </View>
        </Carte>
      )}

      {releves.length > 1 && (
        <>
          <Carte>
            <SousTitre>Température (°C)</SousTitre>
            <Courbes series={[{ nom: 'Température', points: points(releves, 'tempC') }]} unite="°C" decimales={1} />
          </Carte>
          <Carte>
            <SousTitre>Vent (km/h)</SousTitre>
            <Courbes
              series={[
                { nom: 'Vent moyen', points: points(releves, 'ventKmh') },
                { nom: 'Rafales', points: points(releves, 'rafaleKmh') },
              ]}
              unite="km/h"
              zero
            />
          </Carte>
          <Carte>
            <SousTitre>Humidité (%)</SousTitre>
            <Courbes series={[{ nom: 'Humidité', points: points(releves, 'humidite') }]} unite="%" />
          </Carte>
        </>
      )}

      {jours.length > 0 && (
        <Carte>
          <SousTitre>Pluie par jour</SousTitre>
          <Texte doux>
            {fmt(total30, 1)} mm sur {jours.length} jour(s) enregistré(s) par le NAS
          </Texte>
          <BarresParJour jours={jours} unite="mm" />
        </Carte>
      )}

      <Texte doux>Tirez vers le bas pour actualiser. Le NAS garde un relevé toutes les 5 minutes.</Texte>
    </ScrollView>
  );
}
