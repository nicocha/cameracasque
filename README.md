<p align="center">
  <img src="docs/img/icon-256.png" width="96" height="96" alt="">
</p>

<h1 align="center">Caméra Casque</h1>

<p align="center">
  Application iPhone et Android, libre et gratuite, <strong>compatible Cambox V3+ et V4</strong>.<br>
  Aperçu en direct, enregistrement, galerie et réglages de votre caméra casque.
</p>

<p align="center">
  <a href="https://cameracasque.fr/">Site</a> ·
  <a href="https://cameracasque.fr/#installer">Installer</a> ·
  <a href="https://github.com/nicocha/cameracasque/issues">Signaler un problème</a> ·
  <a href="README.en.md">English</a>
</p>

<p align="center">
  <img src="docs/img/camera-dark.webp" width="200" alt="Écran Caméra : aperçu en direct">
  <img src="docs/img/gallery-light.webp" width="200" alt="Écran Galerie">
  <img src="docs/img/settings-light.webp" width="200" alt="Écran Réglages">
</p>

## Pourquoi

Cambox a fermé et son application a disparu de l’App Store et de Google Play. Les caméras, elles, fonctionnent
toujours. Caméra Casque est une app indépendante, écrite de zéro à partir du protocole WiFi de la caméra
(Novatek pour la V3+, CGI pour la V4), pour que les possesseurs de Cambox puissent continuer à s’en servir :
sports équestres, sports mécaniques, karting, vélo, ski.

## Fonctions

- Aperçu en direct pour cadrer (désactivé au lancement, bouton œil sur l’image), enregistrement vidéo et photo à distance
- Galerie de la carte SD façon Photos : lecture, balayage entre les éléments, enregistrer dans Photos, partager, supprimer (sélection multiple) ; filtres, fichiers déjà importés signalés, extrait de 30 s ou 1 min à partager
- Tous les réglages de la caméra (résolution, durée des fichiers, WDR, exposition, WiFi…), batterie, espace libre (V3+) et firmware ; alertes batterie faible et carte pleine
- Rejoindre le WiFi de la caméra depuis l'app ; liens `cambox://do/record`, `stop` et `photo` pour Raccourcis, Siri et le bouton Action
- Mode démo : une caméra simulée pour essayer l'app sans caméra
- Modèle détecté automatiquement (V3+ ou V4) ; aide intégrée tirée des manuels V3+, V4 et V4 Pro
- Mode clair et sombre, VoiceOver, grandes tailles de texte, iPhone Duo (écrans extérieur et intérieur, pliage pendant la lecture)
- Français et anglais
- Aucune donnée collectée : l’app ne parle qu’à la caméra, sur son réseau WiFi

## Compatibilité

| | |
|---|---|
| Caméra | Cambox V3+ (firmware V1.26A testé), Cambox V4 / V4 Plus / V4 Pro (V4 Pro firmware 1.2.7 testé) |
| iPhone | iOS 16.4 ou plus récent |
| Android | Android 8 ou plus récent |

## Installer

- **Android** : test fermé Google Play, ouvert à tous. Rejoindre le groupe
  [Testeurs Caméra Casque](https://groups.google.com/g/testeurs-cameracasque), puis
  [l’invitation Google Play](https://play.google.com/apps/testing/fr.cameracasque.app).
- **iPhone** : [App Store](https://apps.apple.com/fr/app/cam%C3%A9ra-casque/id6833159278).

Détails sur [cameracasque.fr](https://cameracasque.fr/#installer).

## Utiliser

1. Allumer la caméra, activer son WiFi.
2. Connecter le téléphone au WiFi de la caméra (SSID `CAMBOX…`), ou toucher « Rejoindre le WiFi de la caméra » dans l'app.
3. Ouvrir l’app : « Caméra non connectée » disparaît dès que la caméra répond. Un autre appareil à la même adresse (box, point d'accès) n'est pas pris pour une caméra.

**Android** : ce WiFi n’a pas d’internet, donc Android peut envoyer le trafic par la 4G.
Si l’app reste « Non connectée », choisissez « Rester connecté » au message d’Android
ou coupez les données mobiles. Rejoindre la caméra depuis l'app (Android 10 et plus) évite ce problème.

## Structure du dépôt

```
app/         l’application (Expo / React Native) — doc développeur : app/README.md
app/store/   fiches et captures App Store (ios/) et Google Play (android/)
docs/        le site web, publié par GitHub Pages (dossier /docs de la branche main)
```

## Compiler

L’aperçu en direct passe par VLC (module natif) : **Expo Go ne suffit pas**, il faut un dev build.

```sh
cd app
npm install
npx expo run:ios --device       # iPhone branché (compte Apple, même gratuit)
npx expo run:android --device   # téléphone Android branché, débogage USB activé
```

Architecture du code, protocoles des caméras, tests sans caméra et publication : [app/README.md](app/README.md).

## Site web

Site statique (HTML, CSS, JS), sans build. Pour le prévisualiser en local :

```sh
cd docs
python3 -m http.server 8000     # puis http://localhost:8000 (anglais : /en/)
```

Passer par un serveur plutôt qu’ouvrir `index.html` directement : `docs/en/site.js` est un lien symbolique
vers `docs/site.js`. Les liens de téléchargement (App Store, Google Play, GitHub) se règlent dans `CONFIG`,
en haut de `docs/site.js`.

Publication : un push sur `main` met le site en ligne via GitHub Pages (dossier `/docs`, domaine dans `docs/CNAME`).

- Le site existe en français (`docs/`) et en anglais (`docs/en/`) : modifier les deux.
- Après une modification du CSS ou du JS, incrémenter le `?v=` dans les pages HTML.
- SEO : URL canonique, Open Graph, `sitemap.xml`, `robots.txt` et JSON-LD (`SoftwareApplication`, `FAQPage`).
  Si la FAQ change, garder le bloc `FAQPage` identique au texte visible.

## Contribuer

Les tickets et les pull requests sont les bienvenus. Commencer par [app/README.md](app/README.md).
Avant d’envoyer une modification : `npm run lint`, `npx tsc --noEmit` et `node src/camera.check.ts` dans `app/`.

## Licence et marques

Code sous licence [MIT](LICENSE).

Caméra Casque est un projet indépendant, non affilié à Cambox Vision et non approuvé par elle.
Cambox® est une marque de Cambox Vision (INPI n° 4380732), citée uniquement pour indiquer la compatibilité,
jamais comme nom de l’app ni dans son icône.
Les manuels et les applications d’origine de Cambox ne sont pas distribués dans ce dépôt.
Photos des caméras sur le site : © Cambox Vision.
