# Installer Registre Vigne sur le NAS (UGREEN DXP2800)

Le serveur garde les données de tous vos téléphones, en fait une copie chaque jour
(60 jours conservés, dans `donnees/sauvegardes/`) et sert la version web de l'app.

## 1. Créer le projet Docker

(Les intitulés peuvent varier un peu selon la version d'UGOS.)

1. Dans UGOS Pro, ouvrez **Docker**, puis **Projet** › **Créer**.
2. Nom : `registre-vigne`. Emplacement : un dossier partagé, par exemple `docker/registre-vigne`.
3. Collez le contenu de [`docker-compose.yml`](docker-compose.yml).
4. Remplacez `remplacez-par-votre-code` par un code long (au moins 16 caractères).
   C'est lui qui protège vos données : ne le partagez qu'avec les personnes qui saisissent.
5. Lancez le projet. Au premier démarrage, le NAS télécharge l'image (environ 100 Mo).

Vérification : depuis un ordinateur à la maison, ouvrez `http://<adresse-du-nas>:8080`.
L'app doit s'afficher.

## 2. L'ouvrir depuis l'extérieur

Le serveur écoute en HTTP sur le port 8080. Pour la 4G, passez par ce que vous avez déjà :

- **Nom de domaine** : ajoutez un proxy inverse vers `http://localhost:8080` avec un
  certificat HTTPS (Let's Encrypt), par exemple `https://registre.mondomaine.fr`.
  Sur iPhone, le GPS de l'étape 2 exigera HTTPS.
- **VPN** (Tailscale, WireGuard…) : utilisez l'adresse du NAS dans le VPN,
  par exemple `http://100.x.y.z:8080`.

## 3. Relier les téléphones

Dans l'app : **Accueil** › **Serveur NAS**, saisissez l'adresse et le code, puis
**Tester la connexion**.

- Sur le téléphone qui a déjà toutes vos parcelles : **Connecter et envoyer les données
  de ce téléphone**.
- Sur les autres : **Prendre les données du NAS**.

Ensuite chaque saisie part au NAS dans les secondes qui suivent, ou au retour du réseau.

## Mettre à jour

« Arrêter » puis « Démarrer » relance le même conteneur, avec l'image déjà téléchargée :
ce n'est **pas** une mise à jour. Pour mettre à jour :

1. **Docker** › **Projet** › `registre-vigne` : **Arrêter**.
2. **Docker** › **Image** : supprimer `ghcr.io/huneauadrien-art/registre-vigne`
   (au besoin, supprimer d'abord le conteneur `registre-vigne` dans **Conteneur**).
3. **Projet** › `registre-vigne` : **Démarrer** / **Déployer** : le NAS télécharge la dernière image.

Les données du dossier `donnees` sont conservées. Pour vérifier : dans l'app, écran
**Serveur NAS**, la version du NAS doit être celle de l'app.

## Si le téléchargement de l'image est refusé

L'image est publiée sur GitHub (`ghcr.io`). Si le NAS répond « denied », rendez-la
publique : sur GitHub, **Packages** › `registre-vigne` › **Package settings** ›
**Change visibility** › Public.

## Station météo Davis (WeatherLink)

Le NAS peut relever votre station toutes les 15 minutes et garder l'historique
(400 jours, dans `donnees/meteo.json`). L'app affiche alors la météo sur l'Accueil,
remplit le vent et la température des traitements, et compte la pluie tombée depuis
chaque traitement.

1. Sur https://www.weatherlink.com, connectez-vous, ouvrez **Account** (votre compte),
   puis cliquez sur **Generate v2 Key**. Notez l'**API Key** et l'**API Secret**.
   Ne les envoyez à personne.
2. Dans **Docker** › **Projet** › `registre-vigne` › **Configuration Compose**, sous
   `TZ: "Europe/Paris"`, ajoutez (même retrait que `TZ`) :

   ```yaml
         WEATHERLINK_KEY: "votre API Key"
         WEATHERLINK_SECRET: "votre API Secret"
   ```

3. Enregistrez et redéployez le projet. Dans **Journaux**, la ligne
   `Station météo : …` doit apparaître.

Avec l'abonnement WeatherLink gratuit, la station donne un relevé toutes les 15 minutes
mais pas l'historique : le NAS le construit lui-même à partir du jour de l'installation.
En cas de souci, le fichier `donnees/meteo-brut.json` contient la dernière réponse de
WeatherLink.
