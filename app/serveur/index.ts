// Serveur du NAS : garde les données du registre, les synchronise avec les
// téléphones et sert la version web de l'app. Aucune dépendance hors de Node.
//
// Variables d'environnement :
//   CODE        code d'accès demandé par l'app (obligatoire)
//   PORT        port d'écoute (8080 par défaut)
//   DONNEES     dossier des données et des sauvegardes (/donnees par défaut)
//   SITE        dossier de la version web (./site par défaut)

import { createHash, timingSafeEqual } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { construireCatalogue, FORMAT_EPHY, type CatalogueEphy } from '../src/core/ephy';
import { choisirStation, lireConditionsActuelles, lireConditionsLocales, pluieParJour, type Meteo, type Releve } from '../src/core/meteo';
import { COLLECTIONS, compter, etatServeurVide, synchroniserServeur, type Changements, type EtatServeur } from '../src/core/sync';
import { extraireZip } from './zip';

const CODE = process.env.CODE ?? '';
const PORT = Number(process.env.PORT ?? 8080);
/** Commit d'où vient l'image (donné au build), affiché dans l'app pour vérifier les mises à jour. */
const VERSION = (process.env.VERSION || 'dev').slice(0, 7);
const DONNEES = resolve(process.env.DONNEES ?? '/donnees');
const SITE = resolve(process.env.SITE ?? join(__dirname, '..', 'site'));
const FICHIER = join(DONNEES, 'registre.json');
const SAUVEGARDES = join(DONNEES, 'sauvegardes');
/** Pièces jointes des factures (PDF, photos), un fichier par pièce. */
const PIECES = join(DONNEES, 'pieces');
const JOURS_GARDES = 60;
const TAILLE_MAX = 50 * 1024 * 1024;

if (!CODE) {
  console.error("Il manque la variable CODE (le code d'accès que l'app demandera).");
  process.exit(1);
}
mkdirSync(SAUVEGARDES, { recursive: true });
mkdirSync(PIECES, { recursive: true });

// --- données ----------------------------------------------------------------

function charger(): EtatServeur {
  if (!existsSync(FICHIER)) return etatServeurVide();
  const etat = JSON.parse(readFileSync(FICHIER, 'utf8')) as EtatServeur;
  return { ...etatServeurVide(), ...etat, fiches: { ...etatServeurVide().fiches, ...etat.fiches } };
}

let etat = charger();

/** Écrit d'abord dans un fichier temporaire : une coupure de courant ne corrompt pas les données. */
function enregistrer() {
  const tmp = `${FICHIER}.tmp`;
  writeFileSync(tmp, JSON.stringify(etat));
  renameSync(tmp, FICHIER);
  sauvegarderDuJour();
}

/** Une copie par jour dans sauvegardes/, les 60 derniers jours. */
function sauvegarderDuJour() {
  const jour = new Date().toISOString().slice(0, 10);
  const cible = join(SAUVEGARDES, `registre-${jour}.json`);
  copyFileSync(FICHIER, cible);
  const fichiers = readdirSync(SAUVEGARDES).filter((f) => /^registre-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  for (const vieux of fichiers.slice(0, Math.max(0, fichiers.length - JOURS_GARDES))) unlinkSync(join(SAUVEGARDES, vieux));
}

// --- HTTP -------------------------------------------------------------------

const empreinte = (s: string) => createHash('sha256').update(s).digest();
function autorise(req: IncomingMessage): boolean {
  const recu = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  return timingSafeEqual(empreinte(recu), empreinte(CODE));
}

function json(res: ServerResponse, statut: number, corps: unknown) {
  res.writeHead(statut, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(corps));
}

function lireCorps(req: IncomingMessage): Promise<string> {
  return new Promise((ok, erreur) => {
    const morceaux: Buffer[] = [];
    let taille = 0;
    req.on('data', (m: Buffer) => {
      taille += m.length;
      if (taille > TAILLE_MAX) {
        erreur(new Error('trop gros'));
        req.destroy();
      } else morceaux.push(m);
    });
    req.on('end', () => ok(Buffer.concat(morceaux).toString('utf8')));
    req.on('error', erreur);
  });
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.xml': 'application/xml',
};

/** Identifiant de pièce : lettres, chiffres et tirets, puis une extension connue. Rien d'autre n'atteint le disque. */
const ID_PIECE = /^[a-z0-9-]{6,64}\.(pdf|jpg|jpeg|png|xml)$/;

function servirSite(req: IncomingMessage, res: ServerResponse) {
  const chemin = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let fichier = normalize(join(SITE, chemin));
  if (!fichier.startsWith(SITE)) return json(res, 400, { erreur: 'chemin invalide' });
  // L'app gère elle-même ses pages : tout chemin inconnu renvoie l'app.
  if (!existsSync(fichier) || statSync(fichier).isDirectory()) fichier = join(SITE, 'index.html');
  if (!existsSync(fichier)) return json(res, 404, { erreur: "version web absente de l'image" });
  const statique = fichier.includes(`${join(SITE, '_expo')}`) || fichier.includes(join(SITE, 'assets'));
  res.writeHead(200, {
    'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream',
    'cache-control': statique ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  res.end(readFileSync(fichier));
}

// --- station météo (WeatherLink) -------------------------------------------
//
// Deux sources, la première disponible gagne :
// 1. le boîtier WeatherLink Live sur le réseau local (WEATHERLINK_LIVE = son adresse IP) :
//    relevé chaque minute, sans abonnement ;
// 2. WeatherLink sur internet (WEATHERLINK_KEY + WEATHERLINK_SECRET, créés dans le compte
//    WeatherLink) : relevé toutes les 15 minutes avec l'abonnement gratuit.
// Un relevé est gardé toutes les 5 minutes, 400 jours, dans donnees/meteo.jsonl.

const WL_CLE = process.env.WEATHERLINK_KEY ?? '';
const WL_SECRET = process.env.WEATHERLINK_SECRET ?? '';
/** Station à suivre : son nom (« Saint-Aulais 2 ») ou son numéro ; sinon la première du compte. */
const WL_STATION = process.env.WEATHERLINK_STATION ?? '';
/** Adresse du boîtier sur le réseau local, par exemple 192.168.1.40. */
const WL_LIVE = (process.env.WEATHERLINK_LIVE ?? '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
/** Adresse de l'API (modifiable seulement pour les tests). */
const WL_URL = process.env.WEATHERLINK_URL ?? 'https://api.weatherlink.com/v2';
const FICHIER_METEO = join(DONNEES, 'meteo.jsonl');
const ANCIEN_FICHIER_METEO = join(DONNEES, 'meteo.json');
/** Dernière réponse brute reçue, pour vérifier les champs en cas de souci. */
const FICHIER_METEO_BRUT = join(DONNEES, 'meteo-brut.json');
const JOURS_METEO = 400;
const PAS_SAUVEGARDE_S = 5 * 60;

let releves: Releve[] = chargerReleves();
let actuel: Releve | undefined = releves[releves.length - 1];
let nomStation = '';
let stationInternet = '';
let erreurLocale: string | undefined;
let erreurInternet: string | undefined;

function chargerReleves(): Releve[] {
  const limite = Date.now() / 1000 - JOURS_METEO * 86400;
  let liste: Releve[] = [];
  if (existsSync(FICHIER_METEO))
    liste = readFileSync(FICHIER_METEO, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as Releve;
        } catch {
          return null;
        }
      })
      .filter((r): r is Releve => !!r);
  else if (existsSync(ANCIEN_FICHIER_METEO)) liste = (JSON.parse(readFileSync(ANCIEN_FICHIER_METEO, 'utf8')) as { releves?: Releve[] }).releves ?? [];
  liste = liste.filter((r) => r.t >= limite).sort((a, b) => a.t - b.t);
  // Réécrit le fichier sans les relevés trop anciens.
  writeFileSync(FICHIER_METEO, liste.map((r) => JSON.stringify(r)).join('\n') + (liste.length ? '\n' : ''));
  return liste;
}

/** Nouveau relevé : toujours l'actuel ; gardé dans l'historique toutes les 5 minutes. */
function recevoir(r: Releve) {
  if (actuel && r.t < actuel.t) return;
  // Un relevé internet ne remplace pas un relevé local récent (plus précis, plus frais).
  if (r.source === 'internet' && actuel?.source === 'local' && Date.now() / 1000 - actuel.t < 10 * 60) return;
  actuel = r;
  const dernier = releves[releves.length - 1];
  if (!dernier || r.t - dernier.t >= PAS_SAUVEGARDE_S) {
    releves.push(r);
    appendFileSync(FICHIER_METEO, JSON.stringify(r) + '\n');
    const limite = Date.now() / 1000 - JOURS_METEO * 86400;
    if (releves[0] && releves[0].t < limite) releves = releves.filter((x) => x.t >= limite);
  }
}

async function interrogerBoitier() {
  if (!WL_LIVE) return;
  try {
    const r = await fetch(`http://${WL_LIVE}/v1/current_conditions`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`le boîtier a répondu une erreur (${r.status})`);
    const brut = (await r.json()) as { data?: { did?: string } };
    writeFileSync(FICHIER_METEO_BRUT, JSON.stringify(brut, null, 1));
    const releve = lireConditionsLocales(brut);
    if (!releve) throw new Error('réponse du boîtier sans données de capteur (voir meteo-brut.json)');
    if (!nomStation) nomStation = `WeatherLink Live ${brut.data?.did ?? ''}`.trim();
    erreurLocale = undefined;
    recevoir(releve);
  } catch (e) {
    erreurLocale = `Boîtier WeatherLink Live (${WL_LIVE}) injoignable : ${(e as Error).message}`;
    console.error(erreurLocale);
  }
}

async function appelWeatherLink(chemin: string): Promise<unknown> {
  const r = await fetch(`${WL_URL}${chemin}${chemin.includes('?') ? '&' : '?'}api-key=${encodeURIComponent(WL_CLE)}`, {
    headers: { 'X-Api-Secret': WL_SECRET },
    signal: AbortSignal.timeout(20_000),
  });
  if (r.status === 401 || r.status === 403) throw new Error('WeatherLink refuse la clé : vérifiez WEATHERLINK_KEY et WEATHERLINK_SECRET.');
  if (!r.ok) throw new Error(`WeatherLink a répondu une erreur (${r.status}).`);
  return r.json();
}

async function interrogerInternet() {
  if (!WL_CLE || !WL_SECRET) return;
  try {
    if (!stationInternet) {
      type Station = { station_id?: number; station_id_uuid?: string; station_name?: string };
      const { stations = [] } = (await appelWeatherLink('/stations')) as { stations?: Station[] };
      console.log(`Stations du compte WeatherLink : ${stations.map((s) => `« ${s.station_name} » (n° ${s.station_id})`).join(', ') || 'aucune'}`);
      const choisie = choisirStation(stations, WL_STATION);
      if (!choisie) throw new Error(`Station « ${WL_STATION} » introuvable sur ce compte WeatherLink.`);
      stationInternet = String(choisie.station_id);
      nomStation = choisie.station_name ?? stationInternet;
      console.log(`Station météo : ${nomStation}`);
    }
    const brut = await appelWeatherLink(`/current/${encodeURIComponent(stationInternet)}`);
    if (!WL_LIVE) writeFileSync(FICHIER_METEO_BRUT, JSON.stringify(brut, null, 1));
    const r = lireConditionsActuelles(brut);
    if (!r) throw new Error('Réponse de WeatherLink sans données de capteur (voir meteo-brut.json).');
    erreurInternet = undefined;
    recevoir(r);
  } catch (e) {
    erreurInternet = (e as Error).message;
    console.error(`Météo : ${erreurInternet}`);
  }
}

function meteoPourApp(): Meteo {
  const depuis = Date.now() / 1000 - 48 * 3600;
  const recents = releves.filter((r) => r.t >= depuis);
  // Le relevé actuel (chaque minute) termine la courbe s'il n'est pas encore gardé.
  if (actuel && recents[recents.length - 1]?.t !== actuel.t) recents.push(actuel);
  // Erreur à montrer : celle du boîtier s'il est prévu et en panne ; celle d'internet si c'est la source utilisée.
  const erreurs = [WL_LIVE ? erreurLocale : undefined, !WL_LIVE || erreurLocale ? erreurInternet : undefined].filter(Boolean);
  return {
    configuree: !!(WL_LIVE || (WL_CLE && WL_SECRET)),
    station: nomStation || undefined,
    actuel,
    releves: recents,
    pluieParJour: pluieParJour(actuel ? [...releves, actuel] : releves),
    erreur: erreurs.join(' ; ') || undefined,
  };
}

void interrogerBoitier();
void interrogerInternet();
setInterval(() => void interrogerBoitier(), 60 * 1000);
setInterval(() => void interrogerInternet(), 15 * 60 * 1000);

// --- catalogue officiel des produits phyto (E-Phy) --------------------------
//
// Données ouvertes de l'Anses sur data.gouv.fr, mises à jour chaque semaine. Le NAS les
// télécharge tous les 3 jours et garde un catalogue réduit dans donnees/ephy.json.gz.

/** Adresse stable du zip CSV UTF-8 (modifiable seulement pour les tests). */
const EPHY_URL = process.env.EPHY_URL ?? 'https://www.data.gouv.fr/api/1/datasets/r/cb51408e-2b97-43a4-94e2-c0de5c3bf5b2';
const FICHIER_EPHY = join(DONNEES, 'ephy.json.gz');
const AGE_EPHY_MS = 3 * 86400_000;
const RETIRES_GARDES_ANS = 8;

let ephyDate: string | undefined;
let ephyErreur: string | undefined;
let ephyEnCours = false;

if (existsSync(FICHIER_EPHY))
  try {
    const c = JSON.parse(gunzipSync(readFileSync(FICHIER_EPHY)).toString('utf8')) as CatalogueEphy;
    if (c.format === FORMAT_EPHY) ephyDate = c.date;
  } catch {
    // Fichier abîmé : il sera téléchargé à nouveau.
  }

async function actualiserEphy() {
  if (ephyEnCours || (ephyDate && Date.now() - statSync(FICHIER_EPHY).mtimeMs < AGE_EPHY_MS)) return;
  ephyEnCours = true;
  try {
    const r = await fetch(EPHY_URL, { signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`data.gouv.fr a répondu une erreur (${r.status})`);
    const zip = Buffer.from(await r.arrayBuffer());
    // Le nom du fichier porte la date des données : …-csv-20261223-utf8.zip
    const j = r.url.match(/(20\d{2})(\d{2})(\d{2})-utf8/);
    const date = j ? `${j[1]}-${j[2]}-${j[3]}` : new Date().toISOString().slice(0, 10);
    const lire = (nom: string) => {
      const f = extraireZip(zip, nom);
      if (!f) throw new Error(`fichier ${nom} absent du zip`);
      return f.toString('utf8');
    };
    const limite = `${new Date().getFullYear() - RETIRES_GARDES_ANS}-01-01`;
    const c = construireCatalogue(
      { produits: lire('produits_utf8.csv'), usages: lire('usages_des_produits_autorises_utf8.csv'), conditions: lire('produits_condition_emploi_utf8.csv') },
      date,
      limite,
    );
    // Un fichier tronqué ne remplace pas un bon catalogue.
    if (c.produits.filter((p) => p.usages.length > 0).length < Number(process.env.EPHY_MIN ?? 500)) throw new Error('catalogue incomplet');
    const tmp = `${FICHIER_EPHY}.tmp`;
    writeFileSync(tmp, gzipSync(JSON.stringify(c)));
    renameSync(tmp, FICHIER_EPHY);
    ephyDate = date;
    ephyErreur = undefined;
    console.log(`Catalogue E-Phy du ${date} : ${c.produits.length} produits.`);
  } catch (e) {
    ephyErreur = `Catalogue E-Phy non téléchargé : ${(e as Error).message}`;
    console.error(ephyErreur);
  } finally {
    ephyEnCours = false;
  }
}

void actualiserEphy();
setInterval(() => void actualiserEphy(), 3600_000);

const serveur = createServer(async (req, res) => {
  // L'app web peut aussi être ouverte depuis une autre adresse (GitHub Pages) : on autorise les appels.
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'authorization, content-type');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();

  const url = (req.url ?? '/').split('?')[0];
  try {
    if (url === '/api/meteo' && req.method === 'GET') {
      if (!autorise(req)) return json(res, 401, { erreur: "Code d'accès incorrect." });
      return json(res, 200, meteoPourApp());
    }
    if (url === '/api/ephy' && req.method === 'GET') {
      if (!autorise(req)) return json(res, 401, { erreur: "Code d'accès incorrect." });
      return json(res, 200, { format: FORMAT_EPHY, date: ephyDate, enCours: ephyEnCours, erreur: ephyErreur });
    }
    if (url === '/api/ephy/catalogue' && req.method === 'GET') {
      if (!autorise(req)) return json(res, 401, { erreur: "Code d'accès incorrect." });
      if (!ephyDate) return json(res, 404, { erreur: 'catalogue pas encore téléchargé' });
      // Envoyé tel quel (compressé) : l'app le garde ainsi et le décompresse elle-même.
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(readFileSync(FICHIER_EPHY));
    }
    if (url === '/api/etat' && req.method === 'GET') {
      if (!autorise(req)) return json(res, 401, { erreur: "Code d'accès incorrect." });
      return json(res, 200, { ok: true, version: VERSION, rev: etat.rev, fiches: compter(etat) });
    }
    if (url === '/api/sync' && req.method === 'POST') {
      if (!autorise(req)) return json(res, 401, { erreur: "Code d'accès incorrect." });
      const { depuis, changements } = JSON.parse(await lireCorps(req)) as { depuis?: number; changements?: Changements };
      const r = synchroniserServeur(etat, changements ?? {}, Number(depuis) || 0);
      etat = r.etat;
      if (r.modifie) enregistrer();
      return json(res, 200, { rev: r.rev, recues: r.recues, collections: COLLECTIONS });
    }
    const piece = url.match(/^\/api\/pieces\/([^/]+)$/);
    if (piece) {
      if (!autorise(req)) return json(res, 401, { erreur: "Code d'accès incorrect." });
      const id = decodeURIComponent(piece[1]);
      if (!ID_PIECE.test(id)) return json(res, 400, { erreur: 'identifiant de pièce invalide' });
      const fichier = join(PIECES, id);
      if (req.method === 'POST') {
        // Corps : { base64 } (le plus simple à envoyer depuis le téléphone).
        const { base64 } = JSON.parse(await lireCorps(req)) as { base64?: string };
        if (!base64) return json(res, 400, { erreur: 'pièce vide' });
        const tmp = `${fichier}.tmp`;
        writeFileSync(tmp, Buffer.from(base64, 'base64'));
        renameSync(tmp, fichier);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET') {
        if (!existsSync(fichier)) return json(res, 404, { erreur: 'pièce absente du NAS' });
        res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'private, max-age=86400' });
        return res.end(readFileSync(fichier));
      }
      return json(res, 405, { erreur: 'méthode non permise' });
    }
    if (url.startsWith('/api/')) return json(res, 404, { erreur: 'inconnu' });
    servirSite(req, res);
  } catch (e) {
    console.error(e);
    json(res, 500, { erreur: (e as Error).message });
  }
});

serveur.listen(PORT, () => console.log(`Registre Vigne ${VERSION} : http://0.0.0.0:${PORT} — données dans ${DONNEES}`));
