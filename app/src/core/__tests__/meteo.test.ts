import { describe, expect, it } from 'vitest';
import { choisirStation, directionEnLettres, jourDe, lireConditionsActuelles, lireConditionsLocales, pluieDepuis, pluieParJour, releveRecent } from '../meteo';

// Réponse de GET /v2/current/{station} au format de la documentation WeatherLink (valeurs inventées).
const reponse = {
  station_id: 123456,
  generated_at: 1795330000,
  sensors: [
    {
      lsid: 1, sensor_type: 37, data_structure_type: 10,
      data: [{
        ts: 1795329900, tx_id: 1, temp: 59, hum: 72.5, dew_point: 50,
        wind_speed_last: 8, wind_dir_last: 230, wind_speed_avg_last_2_min: 6.5, wind_speed_avg_last_10_min: 6,
        wind_dir_scalar_avg_last_10_min: 225, wind_speed_hi_last_2_min: 12, wind_speed_hi_last_10_min: 15,
        rain_size: 2, rain_rate_last_clicks: 5, rain_rate_last_in: 0.039, rain_rate_last_mm: 1,
        rainfall_daily_clicks: 19, rainfall_daily_in: 0.15, rainfall_daily_mm: 3.8,
        rainfall_last_24_hr_clicks: 30, rainfall_last_24_hr_in: 0.236, rainfall_last_24_hr_mm: 6,
      }],
    },
    { lsid: 2, sensor_type: 242, data_structure_type: 12, data: [{ ts: 1795329900, bar_sea_level: 29.92, bar_absolute: 29.5, bar_trend: -0.02 }] },
    { lsid: 3, sensor_type: 504, data_structure_type: 15, data: [{ ts: 1795329900, battery_voltage: 4500 }] },
  ],
};

describe('conditions actuelles WeatherLink Live', () => {
  it('convertit en °C, km/h, mm et hPa', () => {
    expect(lireConditionsActuelles(reponse)).toEqual({
      t: 1795329900,
      tempC: 15,
      humidite: 72.5,
      pointRoseeC: 10,
      ventKmh: 9.7, // moyenne 10 min : 6 mph
      rafaleKmh: 24.1, // 15 mph
      ventDirection: 225,
      pluieJourMm: 3.8,
      pluie24hMm: 6,
      intensitePluieMmH: 1,
      pressionHpa: 1013.2,
      tendancePressionHpa: -0.7,
      source: 'internet',
    });
  });

  it('se débrouille sans les champs en mm (clics × taille du godet)', () => {
    const r = structuredClone(reponse);
    const d = r.sensors[0].data[0] as Record<string, number>;
    delete d.rainfall_daily_mm;
    delete d.rainfall_daily_in;
    expect(lireConditionsActuelles(r)?.pluieJourMm).toBe(3.8); // 19 clics de 0,2 mm
  });

  it('ignore une réponse sans capteur', () => {
    expect(lireConditionsActuelles({ sensors: [] })).toBeNull();
    expect(lireConditionsActuelles({ code: 401 })).toBeNull();
  });
});

describe('pluie', () => {
  const t = (iso: string) => Date.parse(iso) / 1000;
  it('garde le plus grand cumul de chaque jour, à l’heure de Paris', () => {
    const parJour = pluieParJour([
      { t: t('2026-11-20T08:00:00Z'), pluieJourMm: 2 },
      { t: t('2026-11-20T18:00:00Z'), pluieJourMm: 7.4 },
      { t: t('2026-11-20T23:30:00Z'), pluieJourMm: 0.2 }, // 00:30 à Paris : jour suivant
      { t: t('2026-11-21T12:00:00Z'), pluieJourMm: 1 },
    ]);
    expect(parJour).toEqual({ '2026-11-20': 7.4, '2026-11-21': 1 });
    expect(jourDe(t('2026-11-20T23:30:00Z'))).toBe('2026-11-21');
  });

  it('additionne la pluie depuis un traitement et signale les jours sans relevé', () => {
    const parJour = { '2026-11-18': 4, '2026-11-19': 10, '2026-11-21': 2.5 };
    expect(pluieDepuis(parJour, '2026-11-18', '2026-11-21')).toEqual({ mm: 12.5, joursManquants: 1 });
    expect(pluieDepuis(parJour, '2026-11-18', '2026-11-21', true)).toEqual({ mm: 16.5, joursManquants: 1 });
  });

  it('donne la direction en lettres et juge la fraîcheur d’un relevé', () => {
    expect([0, 44, 225, 350].map(directionEnLettres)).toEqual(['N', 'NE', 'SO', 'N']);
    expect(releveRecent({ t: 1000 }, 1000 + 30 * 60)).toBe(true);
    expect(releveRecent({ t: 1000 }, 1000 + 60 * 60)).toBe(false);
  });
});

describe('boîtier WeatherLink Live sur le réseau local', () => {
  // Format de GET http://<adresse>/v1/current_conditions (valeurs inventées) : pluie en clics.
  const local = {
    data: {
      did: '001D0A000000',
      ts: 1795330060,
      conditions: [
        {
          lsid: 1, data_structure_type: 1, txid: 1, temp: 59, hum: 72.5, dew_point: 50, thw_index: 57.2,
          wind_speed_last: 8, wind_dir_last: 230, wind_speed_avg_last_10_min: 6, wind_dir_scalar_avg_last_10_min: 225,
          wind_speed_hi_last_10_min: 15, rain_size: 2, rain_rate_last: 5, rainfall_daily: 19, rainfall_last_24_hr: 30,
          rainfall_monthly: 400, rainfall_year: 3500, rain_storm: 12, solar_rad: 120, uv_index: 1.5,
        },
        { lsid: 2, data_structure_type: 3, bar_sea_level: 29.92, bar_trend: 0.03, bar_absolute: 29.5 },
        { lsid: 3, data_structure_type: 4, temp_in: 70, hum_in: 40 },
      ],
    },
    error: null,
  };

  it('convertit les clics du pluviomètre en mm', () => {
    expect(lireConditionsLocales(local)).toEqual({
      t: 1795330060,
      tempC: 15,
      humidite: 72.5,
      pointRoseeC: 10,
      ressentiC: 14,
      ventKmh: 9.7,
      rafaleKmh: 24.1,
      ventDirection: 225,
      pluieJourMm: 3.8,
      pluie24hMm: 6,
      intensitePluieMmH: 1,
      pluieMoisMm: 80,
      pluieAnneeMm: 700,
      pluieAverseMm: 2.4,
      pressionHpa: 1013.2,
      tendancePressionHpa: 1,
      rayonnementWm2: 120,
      uv: 1.5,
      source: 'local',
    });
  });

  it('refuse une réponse d’erreur du boîtier', () => {
    expect(lireConditionsLocales({ data: null, error: { code: 404, message: 'x' } })).toBeNull();
  });
});

describe('choix de la station', () => {
  const stations = [
    { station_id: 1, station_id_uuid: 'a', station_name: 'Vaux-Rouillac' },
    { station_id: 2, station_id_uuid: 'b', station_name: 'Saint-Aulais 2' },
  ];
  it('par nom, sans accents ni majuscules, ou par identifiant', () => {
    expect(choisirStation(stations, 'saint aulais 2')?.station_id).toBe(2);
    expect(choisirStation(stations, 'Saint-Aulais')?.station_id).toBe(2);
    expect(choisirStation(stations, '2')?.station_id).toBe(2);
    expect(choisirStation(stations, '')?.station_id).toBe(1);
    expect(choisirStation(stations, 'Inconnue')).toBeUndefined();
  });
});
