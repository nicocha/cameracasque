# Caméra Casque — doc développeur

[English](README.en.md)

L'application Expo / React Native (iOS + Android). Présentation du projet, installation et licence :
[README à la racine](../README.md).

Elle pilote les caméras Cambox via leur WiFi : V3+ avec le protocole HTTP Novatek extrait de l'APK d'origine
(`com.ajn.camboxv3plus` 1.0.1), V4 / V4 Plus / V4 Pro avec le protocole CGI de l'app Cambox 1.5.
Le modèle est détecté automatiquement. L'app synchronise aussi l'horloge de la caméra à la connexion.

## Lancer

Le live passe par VLC (`react-native-vlc-media-player`), donc **Expo Go ne suffit pas** :
il faut un dev build.

```sh
npm install
npx expo run:ios --device     # iPhone branché (compte Apple, même gratuit)
npx expo run:android --device # téléphone Android branché, débogage USB activé
```

Ou dans le cloud avec EAS : `npx eas-cli build -p android --profile preview` (donne un APK à installer).

## Tester

- Parseur : `node src/camera.check.ts`
- Types : `npx tsc --noEmit`
- Lint : `npm run lint` (ESLint `eslint-config-expo` + Prettier) ; formater : `npm run format`
- Sans caméra : « Essayer sans caméra » lance le mode démo (`demo.ts`, médias dans `assets/demo/`). Pour tester le protocole, `EXPO_PUBLIC_CAM_HOST=127.0.0.1:8099` (V3+) ou `EXPO_PUBLIC_CAM4_HOST=…` (V4) pointe l'app
  vers un faux serveur.

## Code

Tout le code est dans `src/` ; `patches/` corrige `react-native-vlc-media-player` (MobileVLCKit 3.7.3, build Android), appliqué par `npm install`.

- `camera.ts` — protocole V3+ (sans dépendance React Native)
- `camera4.ts` — protocole Cambox V4 / V4 Plus / V4 Pro (CGI sur 192.168.2.1, vérifié sur une V4 Pro, firmware 1.2.7). Le modèle est détecté automatiquement (`shared.tsx`)
- `media.ts` — téléchargement vers Photos, partage, miniatures des vidéos V4 (extraites de la vidéo, file d'attente avec délai)
- `help.ts` — contenu de l'aide, réécrit d'après les manuels Cambox V3+, V4 et V4 Pro (gardés en local dans `app/docs/`, ignoré par git, jamais publiés)
- `shared.tsx` — état de connexion, couleurs (système sur iOS), messages d'erreur lisibles, marge de la barre latérale
  de l'iPhone Duo (`sideBarWidth`), écran « contenu indisponible »
- `components/` — formulaire des réglages (SwiftUI sur iOS, React Native ailleurs)
- `demo.ts` — caméra simulée du mode démo, en mémoire
- `../modules/camera-tools/` — module natif local : rejoindre le WiFi de la caméra (`NEHotspotConfiguration` / `WifiNetworkSpecifier`, Android 10+) et découper un extrait sans réencodage (`AVAssetExportSession` / `MediaMuxer`)
- `app/` — écrans (expo-router) : pile racine (`_layout.tsx`) avec le visualiseur `view.tsx` en plein écran au-dessus des onglets natifs `(tabs)/` : `index.tsx` Caméra, `gallery/`, `settings/` (dont `help.tsx`), et `do/[action].tsx` pour les liens `cambox://do/record|stop|photo`

VLC ne sert qu'à l'aperçu en direct (MJPEG, RTSP). La visionneuse utilise expo-video : la vue OpenGL de VLC
bloquait l'affichage quand l'iPhone Duo change d'écran. Au pliage, `view.tsx` recrée la vue du lecteur et reprend
la lecture (pause ou erreur causée par le passage en arrière-plan).

## Protocole V3+

`GET http://192.168.1.254/?custom=1&cmd=<N>[&par=<int>|&str=<texte>]`, réponse XML
`<Cmd>N</Cmd><Status>0</Status>` (0 = OK). Voir `src/camera.ts`.

| cmd            | rôle                                                             |
| -------------- | ---------------------------------------------------------------- |
| 3001 par=0/1/2 | mode photo / vidéo / lecture                                     |
| 2001 par=1/0   | démarrer / arrêter l'enregistrement                              |
| 1001           | photo                                                            |
| 3014           | lire tous les réglages                                           |
| 3015           | liste des fichiers (XML) ; `<url>?custom=1&cmd=4001` = miniature |
| 4003 str=A:\…  | supprimer un fichier                                             |
| 3005 / 3006    | date / heure                                                     |
| 3016           | mode courant (sert aussi de heartbeat)                           |
| 3003 / 3004    | nom / mot de passe WiFi                                          |
| 3010 / 3011    | formater SD / réinitialiser                                      |

Live : `http://192.168.1.254:8192` (MJPEG, mode photo uniquement). Le RTSP du mode vidéo (`rtsp://192.168.1.254/xxx.mov`) envoie l'image en UDP, qu'iOS ne laisse pas passer : l'aperçu utilise donc toujours le flux photo, et la caméra ne passe en mode vidéo que pour enregistrer.

## Publication

- Builds avec EAS (`eas.json`, projet `@nicocha/cameracasque`, numéros de build gérés par EAS) :
  `npx eas-cli build -p android --profile production` (AAB) et `-p ios`. Ne pas laisser
  `EXPO_PUBLIC_CAM_HOST` / `EXPO_PUBLIC_CAM4_HOST` dans l'environnement d'un build de production.
- Google Play : test fermé « Alpha », testeurs = membres du groupe `testeurs-cameracasque@googlegroups.com`.
  Il faut 12 testeurs inscrits pendant 14 jours avant de demander l'accès à la production.
  Une fois en production, remplacer les liens du test par la fiche Google Play dans `CONFIG` de `../docs/site.js`.
- Fiches et captures dans `store/` : `android/fiche.md`, `ios/fiche.md`, captures iOS par taille
  (`6.9/`, `6.3/` obligatoire, `duo-outer/`, `duo-inner/`).

## Nom et icône

L'app s'affiche partout comme « Caméra Casque, compatible Cambox V3+ et V4 » ; voir la section marques du
[README racine](../README.md#licence-et-marques). L'icône (casque intégral, objectif cerclé de jaune) est dans
`assets/icon.svg`. Le projet iOS généré s'appelle `ios/CameraCasque.xcworkspace`.
