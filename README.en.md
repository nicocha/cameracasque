<p align="center">
  <img src="docs/img/icon-256.png" width="96" height="96" alt="">
</p>

<h1 align="center">Caméra Casque</h1>

<p align="center">
  Free and open source iPhone and Android app, <strong>compatible with Cambox V3+ and V4</strong>.<br>
  Live preview, recording, gallery and settings for your helmet camera.
</p>

<p align="center">
  <a href="https://cameracasque.fr/en/">Website</a> ·
  <a href="https://cameracasque.fr/en/#installer">Install</a> ·
  <a href="https://github.com/nicocha/cameracasque/issues">Report an issue</a> ·
  <a href="README.md">Français</a>
</p>

<p align="center">
  <img src="docs/img/camera-dark.webp" width="200" alt="Camera screen: live preview">
  <img src="docs/img/gallery-light.webp" width="200" alt="Gallery screen">
  <img src="docs/img/settings-light.webp" width="200" alt="Settings screen">
</p>

## Why

Cambox has closed and its app is gone from the App Store and Google Play. The cameras still work.
Caméra Casque is an independent app, written from scratch from the camera's WiFi protocol
(Novatek for the V3+, CGI for the V4), so that Cambox owners can keep using them:
equestrian sports, motorsports, karting, cycling, skiing.

## Features

- Live preview for framing (off at launch, eye button on the image), remote video recording and photo capture
- Photos-style gallery of the SD card: playback, swipe between items, save to Photos, share, delete (multiple selection); filters, files already imported marked, 30 s or 1 min clip to share
- All camera settings (resolution, file length, WDR, exposure, WiFi…), battery, free space (V3+) and firmware; low battery and full card alerts
- Join the camera's WiFi from the app; `cambox://do/record`, `stop` and `photo` links for Shortcuts, Siri and the Action button
- Demo mode: a simulated camera to try the app without one
- Model detected automatically (V3+ or V4); built-in help based on the V3+, V4 and V4 Pro manuals
- Light and dark mode, VoiceOver, large text sizes, iPhone Duo (outer and inner screens, folding during playback)
- English and French
- No data collected: the app only talks to the camera, over its WiFi network

## Compatibility

| | |
|---|---|
| Camera | Cambox V3+ (firmware V1.26A tested), Cambox V4 / V4 Plus / V4 Pro (V4 Pro firmware 1.2.7 tested) |
| iPhone | iOS 16.4 or later |
| Android | Android 8 or later |

## Install

- **Android**: Google Play closed test, open to everyone. Join the
  [Caméra Casque testers group](https://groups.google.com/g/testeurs-cameracasque), then accept the
  [Google Play invitation](https://play.google.com/apps/testing/fr.cameracasque.app).
- **iPhone**: [App Store](https://apps.apple.com/app/id6833159278).

Details on [cameracasque.fr](https://cameracasque.fr/en/#installer).

## Use

1. Turn on the camera and enable its WiFi.
2. Connect the phone to the camera's WiFi (SSID `CAMBOX…`), or tap "Join the Camera's WiFi" in the app.
3. Open the app: "Camera Not Connected" goes away as soon as the camera responds. Another device at the same address (router, access point) isn't mistaken for a camera.

**Android**: this WiFi has no internet, so Android may route traffic over mobile data.
If the app stays "Not connected", choose "Stay connected" when Android asks, or turn off mobile data. Joining the camera from the app (Android 10 and later) avoids this.

## Repository layout

```
app/         the app (Expo / React Native) — developer guide: app/README.en.md
app/store/   App Store (ios/) and Google Play (android/) listings and screenshots
docs/        the website, published by GitHub Pages (/docs folder of the main branch)
```

## Build

The live preview uses VLC (a native module): **Expo Go is not enough**, you need a development build.

```sh
cd app
npm install
npx expo run:ios --device       # iPhone plugged in (Apple account, even a free one)
npx expo run:android --device   # Android phone plugged in, USB debugging on
```

Code architecture, camera protocols, testing without a camera and releasing: [app/README.en.md](app/README.en.md).

## Website

Static site (HTML, CSS, JS), no build step. To preview it locally:

```sh
cd docs
python3 -m http.server 8000     # then http://localhost:8000 (English: /en/)
```

Use a server rather than opening `index.html` directly: `docs/en/site.js` is a symlink to `docs/site.js`.
Download links (App Store, Google Play, GitHub) are set in `CONFIG`, at the top of `docs/site.js`.

Publishing: a push to `main` deploys the site through GitHub Pages (`/docs` folder, domain in `docs/CNAME`).

- The site exists in French (`docs/`) and English (`docs/en/`): update both.
- After changing CSS or JS, bump the `?v=` in the HTML pages.
- SEO: canonical URL, Open Graph, `sitemap.xml`, `robots.txt` and JSON-LD (`SoftwareApplication`, `FAQPage`).
  If the FAQ changes, keep the `FAQPage` block identical to the visible text.

## Contributing

Issues and pull requests are welcome. Start with [app/README.en.md](app/README.en.md).
Before submitting a change: `npm run lint`, `npx tsc --noEmit` and `node src/camera.check.ts` in `app/`.

## License and trademarks

Code under the [MIT](LICENSE) license.

Caméra Casque is an independent project, not affiliated with or endorsed by Cambox Vision.
Cambox® is a trademark of Cambox Vision (INPI no. 4380732), used only to indicate compatibility,
never as the app's name or in its icon.
The original Cambox manuals and apps are not distributed in this repository.
Camera photos on the website: © Cambox Vision.
