# Passe-disque

Appli web installable (Android, iPhone, PC). Tu dis ce que tu veux écouter, Gemini choisit les titres, YouTube les joue. Tu peux aussi coller des liens SoundCloud ou YouTube, et partager une playlist par lien ou QR code. Pas de serveur.

## 1. Mettre en ligne avec GitHub Pages (gratuit)

1. Crée un dépôt public sur GitHub, par exemple `passe-disque`.
2. Envoie tous les fichiers de ce dossier à la racine du dépôt.
3. Dans Settings, puis Pages, choisis la branche `main` et le dossier `/ (root)`.
4. Après une ou deux minutes, l'appli est sur `https://TON-PSEUDO.github.io/passe-disque/`.

## 2. Connecter Google (une seule fois)

Appuie sur Générer : l'appli demande les deux clés et donne les liens.

- **Gemini** : sur AI Studio, crée une clé API.
- **YouTube** : dans Google Cloud Console, active « YouTube Data API v3 », crée une clé API, limite-la à cette API et au site `https://TON-PSEUDO.github.io/*`.

Ne mets jamais ces clés dans les fichiers ni sur GitHub. Elles restent dans le navigateur où tu les colles, et ne sont ni dans les partages ni dans les sauvegardes.

## 3. Installer sur le téléphone

- Android (Chrome) : menu, puis « Installer l'application ». Passe-disque apparaît ensuite dans le menu Partager de SoundCloud et YouTube.
- iPhone (Safari) : bouton Partager, puis « Sur l'écran d'accueil ».

## Essayer sur un PC sans mettre en ligne

    python -m http.server 8000

Puis ouvre http://localhost:8000 (si la clé YouTube est limitée à un site, ajoute aussi `http://localhost:8000/*`).

## Les fichiers

| Fichier | Rôle |
|---|---|
| `core.js` | Liens, consigne donnée à Gemini, tri des vidéos, codage du partage |
| `app.js` | Interface, appels à Gemini et YouTube, lecteurs |
| `index.html` | Structure et style |
| `sw.js`, `manifest.webmanifest` | Installation et mode hors connexion |
| `img/` | Images de matériel audio, rendues avec Blender |
| `qrcode.js` | Bibliothèque qrcode-generator 1.4.4 (licence MIT) |

## À savoir

- YouTube accorde 100 recherches par jour, soit environ 6 playlists de 1 h. L'appli garde les vidéos trouvées 30 jours pour en économiser. Remise à zéro vers 9 h en France.
- La dictée (bouton micro) utilise la reconnaissance vocale du navigateur. Dans Chrome, la voix est en général envoyée à Google pour être transcrite. Le bouton est caché si le navigateur ne sait pas le faire.
- Pour changer de modèle Gemini : la ligne `MODELES` dans `app.js`.
- Les playlists sont enregistrées dans le navigateur. Pense à « Copier une sauvegarde » (en bas de Mes titres).
- Après une modification, change `passe-disque-9` en `passe-disque-10` dans `sw.js`.
