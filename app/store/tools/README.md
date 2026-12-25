# Outils des captures stores

Outillage qui a produit les captures App Store et Google Play d'`app/store/` (26-27 oct. 2026). Il vivait dans un dossier temporaire aujourd'hui effacé. Il est reconstitué à partir des transcripts de session Claude Code (`828745be…jsonl`, identique à `cambox/e1b84019…jsonl` pour cette période). Pour chaque fichier, on a pris la dernière version et rejoué les modifications suivantes.

| Fichier | Rôle | Source (ligne du transcript, UTC) |
|---|---|---|
| `media/scenes.py` | 10 scènes « vue casque » en SVG : cheval, moto, vélo, voiture, karting, ski | L9966 (25/10 16:43), puis L10027, L10057, L10577, L10599, L19735, L19749, L19778 (27/10 10:31) |
| `media/make-media.sh` | SVG → JPG 1280×720 (dégradé de ciel + bruit), MP4 de 10 s (zoom lent), vignettes 320×180, images MJPEG du direct | commandes L9966, L10102, L10620, L19778 |
| `media/democam.mjs` + `menu.xml` | Fausse Cambox V3+ utilisée pour les captures : API sur 8099, direct MJPEG sur 8192, socket sur 3333, 39 fichiers | L5430 (17/10), puis L10087, L10164, L19793, L19960 (27/10 10:35) |
| `mocks/mockcam.mjs` | Premier simulateur V3+ (17/10), pas utilisé pour les captures finales | sortie de `cat` en L5417 |
| `mocks/v4/mock4.mjs` + `mediamtx.yml` | Simulateur Cambox V4 (CGI, `/data/100CAMBX`, RTSP via mediamtx), pas utilisé pour les captures | L9428 (25/10), puis les `sed` L16446 et L16560 |
| `capture/tour.py` | Code temporaire `TEMP-TOUR` : l'app suit l'écran demandé à la fausse caméra et active l'aperçu | réécrit le 25/12 |
| `capture/snap.sh`, `capture/snap-android.sh` | Captures des 5 écrans d'un simulateur iOS ou d'un émulateur Android | 25/12 |
| `frames/android.py` + `og.html` | Cadres Google Play et image de présentation (« feature graphic ») | L11625 + L11668 (26/10 10:01) ; `og.html` vient du `cat` en L11596 |
| `frames/render.sh` | Mise en cadre iOS 6.9", 6.3", iPhone Duo et Play, rendue avec Chrome headless puis `magick` | L19434, L20795, L21189, L21413 |
| `frames/duo.py` | Cadres iPhone Duo (extérieur et intérieur) | L21413 (27/10 15:16) |

Seule adaptation par rapport aux originaux : les chemins. `cambox` devient `cameracasque`, et `app/app` devient `app/src/app`.

## Prérequis

`node`, `python3`, ImageMagick 7 (`magick`), `ffmpeg`, Google Chrome. Côté appareils : simulateurs Xcode « iPhone 18 Pro Max » (6,9") et « iPhone Duo » (iOS 27.1), AVD Android `Pixel_9a` (image système Android 37.0). Il faut aussi un **dev client** de l'app installé sur chacun. Sur iOS, voir l'étape 2 ; sur Android, `./gradlew assembleDebug` dans `app/android`.

À l'époque, l'identifiant de l'app était `com.nicocha.cameracasque`. Il est maintenant `fr.cameracasque.app` (`app.json`) : `APP` ci-dessous. Les UDID sont ceux de la machine d'origine : à remplacer.

## Procédure

Refaite le 25/12/2026 pour toutes les captures de la 1.1, iOS et Google Play.

```sh
T=app/store/tools; APP=fr.cameracasque.app
S=<UDID iPhone 18 Pro Max>; D=<UDID iPhone Duo>; SH=$T/out/shots; EN=$T/out/shots-en   # captures brutes, FR et EN

# 1. Médias de synthèse, puis la fausse caméra (laisser tourner)
$T/media/make-media.sh
(cd $T/media && node democam.mjs)            # « demo camera on 8099, 39 files »

# 2. App pour simulateur (Debug), puis code temporaire et Metro branché sur la fausse caméra
(cd app && xcodebuild -workspace ios/CameraCasque.xcworkspace -scheme CameraCasque -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath store/tools/out/dd ARCHS=arm64 build)
python3 $T/capture/tour.py
(cd app && EXPO_PUBLIC_CAM_HOST=127.0.0.1:8099 npx expo start --port 8082 --dev-client --clear)
```

L'app suit l'écran demandé à la fausse caméra : `curl '127.0.0.1:8099/tour?go=2'` (1 Caméra, 2 Galerie, 3 Lecture, 4 Réglages, 5 Aide). Il n'y a donc plus de minutage à caler.

**3. iOS.** Sur chaque simulateur démarré (`xcrun simctl bootstatus $u -b`), une seule fois :

```sh
xcrun simctl install $u $T/out/dd/Build/Products/Debug-iphonesimulator/CameraCasque.app
xcrun simctl spawn $u defaults write $APP EXDevMenuIsOnboardingFinished -bool YES
xcrun simctl spawn $u defaults write $APP EXDevMenuShowFloatingActionButton -bool NO
xcrun simctl spawn $u defaults write $APP EXDevMenuShowsAtLaunch -bool NO
xcrun simctl status_bar $u override --time "9:41" --batteryState charged --batteryLevel 100 --wifiMode active --wifiBars 3 --cellularMode notSupported
```

Puis `capture/snap.sh` prend les 5 écrans (la langue est passée au lancement, inutile de changer celle du simulateur) :

```sh
BOOT=45 $T/capture/snap.sh $S $SH/ios fr dark    # premier lancement : Metro prépare l'app
$T/capture/snap.sh $S $SH/ios fr light           # série claire, pour le site seulement
$T/capture/snap.sh $S $EN/ios en dark
$T/capture/snap.sh $D $SH/duo-outer fr dark 1    # Duo fermé ; de même en anglais vers $EN
$T/capture/snap.sh $D $SH/duo-inner fr dark 3    # Duo ouvert : Device Hub (Xcode) › Shots Duo › bouton « Open »
```

Pour le Duo, retirer ensuite `-dark` des noms de fichiers : `render.sh` attend `duo-*/1-camera.png`. Regarder chaque capture avant de continuer.

**4. Émulateur Pixel 9a** (1080×2424, sans code de verrouillage). `snap-android.sh` règle le mode sombre, la barre d'état, la langue de l'app et masque le menu dev :

```sh
~/Library/Android/sdk/emulator/emulator -avd Pixel_9a -port 5580 -no-window -no-audio -no-snapshot -no-boot-anim &
adb -s emulator-5580 install -r -g app/android/app/build/outputs/apk/debug/app-debug.apk   # -g accorde les autorisations
BOOT=45 $T/capture/snap-android.sh emulator-5580 $SH/android fr    # premier lancement : Metro prépare l'app
$T/capture/snap-android.sh emulator-5580 $EN/android en
```

L'AVD `Pixel_9a` de la machine a un code et une taille d'écran forcée à 720×720. Le 25/12, les captures ont été faites sur un AVD jetable : son `config.ini` copié dans un autre dossier, désigné par `ANDROID_AVD_HOME`.

**5. Nettoyage** : `git checkout app/src/app/_layout.tsx "app/src/app/(tabs)/index.tsx"`, arrêter `democam.mjs` et Metro, puis `xcrun simctl status_bar $u clear` et `adb shell am broadcast -a com.android.systemui.demo -e command exit`.

**6. Mise en cadre** : le script lit le dossier de captures et écrit directement dans `app/store/` (travail intermédiaire dans `tools/out/`) :

```sh
$T/frames/render.sh $SH                     # tout ; ONLY="ios android feature duo" pour choisir
STORE_LANG=en $T/frames/render.sh $EN       # anglais
```

**7. Images qui réutilisent les captures** :

```sh
cd app/store/ios
for l in . en; do for n in 1-camera 2-gallery 3-viewer; do magick $l/6.9/$n.png -crop 924x1952+198+636 +repage $l/header/$n.png; done; sh $l/header/render.sh; done
```

- Site : `magick $SH/ios/<n>-<mode>.png -resize 640x -quality 82 -define webp:method=6 docs/img/<écran>-<mode>.webp`, puis incrémenter leur `?v=` dans les deux `index.html`.
- `docs/img/og.png` : `frames/og.html` rendu par Chrome en 1200×630.

Le rendu dans Chrome utilise une page sur fond noir avec un halo jaune `radial-gradient(… #2a2400 …)`, la police `-apple-system`, un titre blanc en gras et un sous-titre gris `#a1a1a6`. La capture est posée dans un faux contour d'appareil (`.ph`), avec une Dynamic Island dessinée (`.di`) sur iOS 6,9". Ensuite, `magick -alpha off` retire la transparence (Apple la refuse) ; pour la 6,3", `-resize 1206x2622!`.

## Textes par écran

| Écran | Titre (iOS, Android, Duo) | Sous-titre iOS et Duo | Sous-titre Android |
|---|---|---|---|
| 1-camera | Voyez ce que filme votre caméra | Aperçu en direct et enregistrement d’un seul geste. | idem |
| 2-gallery | Toutes vos vidéos, classées par date | Les fichiers de la carte SD, comme dans Photos. | Les fichiers de la carte SD, comme dans votre galerie. |
| 3-viewer | Regardez, enregistrez, partagez | Lecture directe depuis la caméra, puis copie sur l’iPhone. | Lecture directe depuis la caméra, puis copie sur le téléphone. |
| 4-settings | Tous les réglages de la caméra | Résolution, durée des fichiers, exposition, WiFi. | idem |
| 5-help | Le mode d’emploi intégré | Boutons, voyants et connexion, expliqués simplement. | idem |

**Image de présentation** (1024×500) : badge « Compatible Cambox V3+ et V4 », nom « Caméra Casque » avec l'icône, titre « Votre caméra reprend du service. », sous-titre « À cheval, à moto, à vélo, en voiture. App gratuite et open source. ». Le téléphone, légèrement incliné, affiche `1-camera-dark.png` (la capture Android) devant un anneau jaune `#ffe300`.

**Pour l'anglais**, les textes se trouvent à trois endroits :
- les lignes `mk …` et le tableau `T=(…)` de `render.sh` ;
- `caps` dans `android.py`, ainsi que les `replace` qui produisent `feature.html` ;
- `og.html`.

## Non récupéré ou incertain

- **`mockcam.mjs`** attend une image en argument et un `test.mp4` dans le dossier courant. Ce fichier venait de : `ffmpeg -f lavfi -i testsrc=duration=85:size=640x360:rate=10 -pix_fmt yuv420p -c:v libx264 -preset ultrafast test.mp4`.
- **`mock4.mjs`** sert `100CAMBX/VID_000{1,2,3}.MOV`, créés ainsi (L9428) : `ffmpeg -f lavfi -i "testsrc2=size=1280x720:rate=30:duration=$((4+i*2))" -f lavfi -i "sine=frequency=$((300*i)):duration=$((4+i*2))" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest 100CAMBX/VID_000$i.MOV`. Dates fixées par `touch -t 202610240905`, `202610241130` et `202610251015`. Lancement : `node mock4.mjs 8098` et `mediamtx mediamtx.yml`, avec `EXPO_PUBLIC_CAM4_HOST=127.0.0.1:8098`.
- **Hacks « TEMP » plus anciens** (17/10) : `Redirect` dans `index.tsx`, `TEMP-DEBUG` dans `shared.tsx`, galerie en sélection. Ils servaient au débogage et aux premières captures, pas aux visuels actuels. Non repris.
