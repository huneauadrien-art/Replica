// Météo de la station Davis (WeatherLink Live) : lecture des « conditions actuelles » de
// l'API WeatherLink v2, conversion en unités françaises, pluie par jour.
// Partagé entre le serveur du NAS (qui interroge la station) et l'app (qui affiche).

export type Releve = {
  /** Heure du relevé, en secondes Unix. */
  t: number;
  tempC?: number;
  humidite?: number;
  pointRoseeC?: number;
  /** Vent moyen sur 10 minutes (sinon sur 2 min, sinon instantané), km/h. */
  ventKmh?: number;
  /** Rafale la plus forte des 10 dernières minutes, km/h. */
  rafaleKmh?: number;
  /** Direction du vent, en degrés (0 = nord). */
  ventDirection?: number;
  /** Pluie depuis minuit (heure de la station), mm. */
  pluieJourMm?: number;
  pluie24hMm?: number;
  intensitePluieMmH?: number;
  pluieMoisMm?: number;
  pluieAnneeMm?: number;
  /** Pluie de l'averse en cours (cumul depuis le début de l'épisode pluvieux). */
  pluieAverseMm?: number;
  pressionHpa?: number;
  /** Variation de pression sur 3 heures, hPa. */
  tendancePressionHpa?: number;
  /** Température ressentie (indice THW : température, humidité, vent), °C. */
  ressentiC?: number;
  rayonnementWm2?: number;
  uv?: number;
  /** D'où vient le relevé : boîtier WeatherLink Live sur le réseau local, ou WeatherLink sur internet. */
  source?: 'local' | 'internet';
};

export type Meteo = {
  /** La station est configurée sur le NAS (clé WeatherLink ou adresse du boîtier fournie). */
  configuree: boolean;
  /** Nom de la station suivie. */
  station?: string;
  actuel?: Releve;
  /** Relevés des dernières heures, du plus ancien au plus récent. */
  releves: Releve[];
  /** Pluie de chaque jour (AAAA-MM-JJ → mm), d'après les relevés gardés par le NAS. */
  pluieParJour: Record<string, number>;
  /** Dernière erreur de l'appel à WeatherLink (clé refusée, station injoignable…). */
  erreur?: string;
};

const F_VERS_C = (f: number) => ((f - 32) * 5) / 9;
const MPH_VERS_KMH = 1.609344;
const POUCES_VERS_MM = 25.4;
const INHG_VERS_HPA = 33.8639;
const arrondi = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

type Donnee = Record<string, unknown>;

/** Le premier champ numérique présent parmi `cles`, dans l'un des blocs de données. */
function premier(blocs: Donnee[], ...cles: string[]): number | undefined {
  for (const cle of cles)
    for (const b of blocs) {
      const v = b[cle];
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
  return undefined;
}

/** Taille d'un « clic » du pluviomètre, en mm (champ rain_size des stations Davis). */
function mmParClic(blocs: Donnee[]): number {
  switch (premier(blocs, 'rain_size')) {
    case 1:
      return 0.254; // 0,01 pouce
    case 3:
      return 0.1;
    case 4:
      return 0.0254; // 0,001 pouce
    default:
      return 0.2;
  }
}

/** Pluie en mm : champ déjà en mm, sinon en pouces, sinon en clics. */
function pluie(blocs: Donnee[], base: string): number | undefined {
  const mm = premier(blocs, `${base}_mm`);
  if (mm != null) return mm;
  const pouces = premier(blocs, `${base}_in`);
  if (pouces != null) return pouces * POUCES_VERS_MM;
  // Internet : suffixe _clicks ; boîtier sur le réseau local : nom seul, en clics aussi.
  const clics = premier(blocs, `${base}_clicks`, base);
  if (clics != null) return clics * mmParClic(blocs);
  return undefined;
}

/**
 * Lit la réponse de `GET /v2/current/{station}` : une liste de capteurs, chacun avec ses
 * données. Les noms de champs suivent le catalogue des capteurs WeatherLink (températures en
 * °F, vent en mph, pression en inHg) ; ceux qui manquent restent vides.
 */
export function lireConditionsActuelles(reponse: unknown): Releve | null {
  const capteurs = (reponse as { sensors?: { data?: unknown[] }[] })?.sensors;
  if (!Array.isArray(capteurs)) return null;
  const blocs: Donnee[] = capteurs.flatMap((c) => (Array.isArray(c?.data) ? (c.data as Donnee[]) : [])).filter((b) => b && typeof b === 'object');
  if (blocs.length === 0) return null;
  const t = premier(blocs, 'ts') ?? (reponse as { generated_at?: number }).generated_at ?? Math.floor(Date.now() / 1000);
  return { ...releveDepuisBlocs(blocs, t), source: 'internet' };
}

/**
 * Lit la réponse du boîtier WeatherLink Live sur le réseau local
 * (`GET http://<adresse>/v1/current_conditions`) : mêmes noms de champs, pluie en clics.
 */
export function lireConditionsLocales(reponse: unknown): Releve | null {
  const data = (reponse as { data?: { ts?: number; conditions?: unknown[] } | null })?.data;
  if (!data || !Array.isArray(data.conditions)) return null;
  // Types 1 (ISS, extérieur) et 3 (baromètre) ; le type 4 est l'intérieur de la maison.
  const blocs = (data.conditions as Donnee[]).filter((b) => b && typeof b === 'object' && b.data_structure_type !== 4);
  if (blocs.length === 0) return null;
  return { ...releveDepuisBlocs(blocs, data.ts ?? Math.floor(Date.now() / 1000)), source: 'local' };
}

function releveDepuisBlocs(blocs: Donnee[], t: number): Releve {
  const temp = premier(blocs, 'temp', 'temp_out');
  const rosee = premier(blocs, 'dew_point');
  const ressenti = premier(blocs, 'thw_index', 'wind_chill');
  const vent = premier(blocs, 'wind_speed_avg_last_10_min', 'wind_speed_avg_last_2_min', 'wind_speed_10_min_avg', 'wind_speed_avg_last_1_min', 'wind_speed_last', 'wind_speed');
  const rafale = premier(blocs, 'wind_speed_hi_last_10_min', 'wind_gust_10_min', 'wind_speed_hi_last_2_min');
  const pression = premier(blocs, 'bar_sea_level', 'bar', 'bar_absolute');
  const tendance = premier(blocs, 'bar_trend');
  const intensite = pluie(blocs, 'rain_rate_last') ?? pluie(blocs, 'rain_rate');

  return {
    t,
    tempC: temp != null ? arrondi(F_VERS_C(temp)) : undefined,
    humidite: premier(blocs, 'hum', 'hum_out'),
    pointRoseeC: rosee != null ? arrondi(F_VERS_C(rosee)) : undefined,
    ressentiC: ressenti != null ? arrondi(F_VERS_C(ressenti)) : undefined,
    ventKmh: vent != null ? arrondi(vent * MPH_VERS_KMH) : undefined,
    rafaleKmh: rafale != null ? arrondi(rafale * MPH_VERS_KMH) : undefined,
    ventDirection: premier(blocs, 'wind_dir_scalar_avg_last_10_min', 'wind_dir_last', 'wind_dir'),
    pluieJourMm: arrondiPluie(pluie(blocs, 'rainfall_daily') ?? pluie(blocs, 'rain_day')),
    pluie24hMm: arrondiPluie(pluie(blocs, 'rainfall_last_24_hr')),
    intensitePluieMmH: arrondiPluie(intensite),
    pluieMoisMm: arrondiPluie(pluie(blocs, 'rainfall_monthly')),
    pluieAnneeMm: arrondiPluie(pluie(blocs, 'rainfall_year')),
    pluieAverseMm: arrondiPluie(pluie(blocs, 'rain_storm')),
    pressionHpa: pression != null ? arrondi(pression * INHG_VERS_HPA) : undefined,
    tendancePressionHpa: tendance != null ? arrondi(tendance * INHG_VERS_HPA) : undefined,
    rayonnementWm2: premier(blocs, 'solar_rad'),
    uv: premier(blocs, 'uv_index'),
  };
}

/** Station suivie : par identifiant, ou par nom (sans tenir compte des accents ni des majuscules). */
export function choisirStation<S extends { station_id?: number; station_id_uuid?: string; station_name?: string }>(stations: S[], souhait?: string): S | undefined {
  if (!souhait?.trim()) return stations[0];
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const v = norm(souhait);
  return (
    stations.find((s) => String(s.station_id) === souhait.trim() || s.station_id_uuid === souhait.trim()) ??
    stations.find((s) => s.station_name && norm(s.station_name) === v) ??
    stations.find((s) => s.station_name && norm(s.station_name).includes(v))
  );
}

const arrondiPluie = (mm?: number) => (mm == null ? undefined : arrondi(mm, 1));

/** Date AAAA-MM-JJ d'un relevé, à l'heure de Paris (la station remet la pluie à zéro à minuit). */
export function jourDe(t: number, fuseau = 'Europe/Paris'): string {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t * 1000));
}

/**
 * Pluie de chaque jour : le cumul depuis minuit ne fait que monter dans la journée, donc on
 * garde le plus grand cumul relevé ce jour-là.
 */
export function pluieParJour(releves: Releve[], fuseau = 'Europe/Paris'): Record<string, number> {
  const r: Record<string, number> = {};
  for (const x of releves) {
    if (x.pluieJourMm == null) continue;
    const j = jourDe(x.t, fuseau);
    r[j] = Math.max(r[j] ?? 0, x.pluieJourMm);
  }
  return r;
}

/**
 * Pluie tombée depuis une date (le jour même compte à partir du traitement : on ne connaît
 * que le cumul du jour, donc ce jour-là est compté en entier si `jourInclus`).
 * Renvoie aussi le nombre de jours sans relevé, pour ne pas faire croire à un total sûr.
 */
export function pluieDepuis(parJour: Record<string, number>, depuis: string, jusquA: string, jourInclus = false): { mm: number; joursManquants: number } {
  let mm = 0;
  let joursManquants = 0;
  const d = new Date(`${depuis}T12:00:00Z`);
  if (!jourInclus) d.setUTCDate(d.getUTCDate() + 1);
  const fin = new Date(`${jusquA}T12:00:00Z`);
  while (d <= fin) {
    const j = d.toISOString().slice(0, 10);
    if (j in parJour) mm += parJour[j];
    else joursManquants++;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return { mm: arrondi(mm, 1), joursManquants };
}

/** Direction du vent en lettres : 0 → N, 225 → SO… */
export function directionEnLettres(deg?: number): string {
  if (deg == null) return '';
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return points[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** Relevé assez récent pour servir dans un traitement (moins de 40 minutes). */
export const releveRecent = (r: Releve | undefined, maintenant = Date.now() / 1000) => !!r && maintenant - r.t < 40 * 60;
