# Caméra Casque — developer guide

[Français](README.md)

The Expo / React Native app (iOS + Android). Project overview, installation and license:
[root README](../README.en.md).

It controls Cambox cameras over their WiFi: V3+ with the Novatek HTTP protocol extracted from the original APK
(`com.ajn.camboxv3plus` 1.0.1), V4 / V4 Plus / V4 Pro with the CGI protocol of the Cambox 1.5 app.
The model is detected automatically. The app also syncs the camera clock on connection.

## Run

The live preview uses VLC (`react-native-vlc-media-player`), so **Expo Go is not enough**:
you need a development build.

```sh
npm install
npx expo run:ios --device     # iPhone plugged in (Apple account, even a free one)
npx expo run:android --device # Android phone plugged in, USB debugging on
```

Or in the cloud with EAS: `npx eas-cli build -p android --profile preview` (produces an installable APK).

## Test

- Parser: `node src/camera.check.ts`
- Types: `npx tsc --noEmit`
- Lint: `npm run lint` (ESLint `eslint-config-expo` + Prettier); format: `npm run format`
- Without a camera: "Try Without a Camera" starts demo mode (`demo.ts`, media in `assets/demo/`). To test the protocol, `EXPO_PUBLIC_CAM_HOST=127.0.0.1:8099` (V3+) or `EXPO_PUBLIC_CAM4_HOST=…` (V4) points the app
  to a fake server.

## Code

All the code is in `src/`; `patches/` fixes `react-native-vlc-media-player` (MobileVLCKit 3.7.3, Android build), applied by `npm install`.

- `camera.ts` — V3+ protocol (no React Native dependency)
- `camera4.ts` — Cambox V4 / V4 Plus / V4 Pro protocol (CGI on 192.168.2.1, verified on a V4 Pro, firmware 1.2.7). The model is detected automatically (`shared.tsx`)
- `media.ts` — download to Photos, sharing, V4 video thumbnails (extracted from the video, throttled queue)
- `help.ts` — help content, rewritten from the Cambox V3+, V4 and V4 Pro manuals (kept locally in `app/docs/`, ignored by git, never published)
- `shared.tsx` — connection state, colors (system colors on iOS), readable error messages, iPhone Duo side bar
  margin (`sideBarWidth`), "content unavailable" screen
- `components/` — settings form (SwiftUI on iOS, React Native elsewhere)
- `demo.ts` — the demo mode's simulated camera, in memory
- `../modules/camera-tools/` — local native module: join the camera's WiFi (`NEHotspotConfiguration` / `WifiNetworkSpecifier`, Android 10+) and cut a clip without re-encoding (`AVAssetExportSession` / `MediaMuxer`)
- `app/` — screens (expo-router): root stack (`_layout.tsx`) with the full-screen viewer `view.tsx` above the native tabs `(tabs)/`: `index.tsx` Camera, `gallery/`, `settings/` (including `help.tsx`), and `do/[action].tsx` for the `cambox://do/record|stop|photo` links

VLC is only used for the live preview (MJPEG, RTSP). The viewer uses expo-video: VLC's OpenGL view
froze the display when the iPhone Duo switches screens. On fold, `view.tsx` recreates the player view and resumes
playback (pause or error caused by going to the background).

## V3+ protocol

`GET http://192.168.1.254/?custom=1&cmd=<N>[&par=<int>|&str=<text>]`, XML response
`<Cmd>N</Cmd><Status>0</Status>` (0 = OK). See `src/camera.ts`.

| cmd            | purpose                                                |
| -------------- | ------------------------------------------------------ |
| 3001 par=0/1/2 | photo / video / playback mode                          |
| 2001 par=1/0   | start / stop recording                                 |
| 1001           | photo                                                  |
| 3014           | read all settings                                      |
| 3015           | file list (XML); `<url>?custom=1&cmd=4001` = thumbnail |
| 4003 str=A:\…  | delete a file                                          |
| 3005 / 3006    | date / time                                            |
| 3016           | current mode (also used as heartbeat)                  |
| 3003 / 3004    | WiFi name / password                                   |
| 3010 / 3011    | format SD / reset                                      |

Live: `http://192.168.1.254:8192` (MJPEG, photo mode only). Video mode RTSP (`rtsp://192.168.1.254/xxx.mov`) sends the image over UDP, which iOS blocks: the preview therefore always uses the photo stream, and the camera only switches to video mode to record.

## Release

- Builds with EAS (`eas.json`, project `@nicocha/cameracasque`, build numbers managed by EAS):
  `npx eas-cli build -p android --profile production` (AAB) and `-p ios`. Do not leave
  `EXPO_PUBLIC_CAM_HOST` / `EXPO_PUBLIC_CAM4_HOST` in the environment of a production build.
- Google Play: "Alpha" closed test, testers = members of the `testeurs-cameracasque@googlegroups.com` group.
  12 testers must be opted in for 14 days before requesting production access.
  Once in production, replace the test links with the Google Play listing in `CONFIG` of `../docs/site.js`.
- Listings and screenshots in `store/`: `android/fiche.md`, `ios/fiche.md`, iOS screenshots by size
  (`6.9/`, `6.3/` required, `duo-outer/`, `duo-inner/`).

## Name and icon

The app is shown everywhere as "Caméra Casque, compatible with Cambox V3+ and V4"; see the trademarks section of the
[root README](../README.en.md#license-and-trademarks). The icon (full-face helmet, lens ringed in yellow) is in
`assets/icon.svg`. The generated iOS project is `ios/CameraCasque.xcworkspace`.
