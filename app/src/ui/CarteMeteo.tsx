import { router } from 'expo-router';
import { View } from 'react-native';
import { directionEnLettres, type Meteo } from '../core/meteo';
import { fmt, VENT_MAX_KMH } from '../core/registre';
import { Badge, Carte, Ligne, Texte } from './kit';

/** Il y a combien de temps, en clair. */
export function ilYa(t: number, maintenant = Date.now() / 1000): string {
  const min = Math.max(0, Math.round((maintenant - t) / 60));
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} jours`;
}

export function CarteMeteo({ meteo, horsLigne }: { meteo: Meteo | null; horsLigne: boolean }) {
  if (!meteo) return null;
  if (!meteo.configuree)
    return (
      <Carte>
        <Texte gras>Station météo</Texte>
        <Texte doux>Pas encore reliée : ajoutez la clé WeatherLink dans le projet Docker du NAS (voir le guide nas/README.md).</Texte>
      </Carte>
    );
  const a = meteo.actuel;
  const ventFort = a?.ventKmh != null && a.ventKmh > VENT_MAX_KMH;
  const ancien = a && Date.now() / 1000 - a.t > 40 * 60;
  return (
    <Carte onPress={() => router.push('/meteo')}>
      <Ligne>
        <View style={{ flex: 1 }}>
          <Texte gras>Station météo</Texte>
          <Texte doux>{a ? `Relevé ${ilYa(a.t)}${horsLigne ? ' (NAS injoignable)' : ''}` : 'Aucun relevé pour l’instant.'}</Texte>
        </View>
        {a?.tempC != null && <Texte gras>{fmt(a.tempC, 1)} °C</Texte>}
      </Ligne>
      {a && (
        <>
          <Texte>
            Vent {a.ventKmh != null ? `${fmt(a.ventKmh, 0)} km/h` : '—'}
            {a.ventDirection != null ? ` ${directionEnLettres(a.ventDirection)}` : ''}
            {a.rafaleKmh != null ? ` · rafales ${fmt(a.rafaleKmh, 0)} km/h` : ''}
          </Texte>
          <Texte doux>
            {[
              a.humidite != null && `Humidité ${fmt(a.humidite, 0)} %`,
              a.pluieJourMm != null && `Pluie aujourd'hui ${fmt(a.pluieJourMm, 1)} mm`,
              a.pluie24hMm != null && `24 h : ${fmt(a.pluie24hMm, 1)} mm`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Texte>
          <Ligne>
            {ventFort && !ancien && <Badge texte={`Vent > ${VENT_MAX_KMH} km/h : pas de traitement`} ton="danger" />}
            {!ventFort && !ancien && a.ventKmh != null && <Badge texte="Vent compatible avec un traitement" ton="ok" />}
            {a.intensitePluieMmH ? <Badge texte={`Il pleut (${fmt(a.intensitePluieMmH, 1)} mm/h)`} ton="attention" /> : null}
            {ancien && <Badge texte="Relevé ancien" ton="attention" />}
          </Ligne>
        </>
      )}
      {meteo.erreur && <Texte doux>⚠️ {meteo.erreur}</Texte>}
      <Texte doux>Toucher pour tout voir ›</Texte>
    </Carte>
  );
}
