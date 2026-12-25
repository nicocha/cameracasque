#!/bin/bash
# Screenshots the 5 screens on a booted iOS simulator, with tour.py applied, media/democam.mjs and Metro (port 8082) running.
# Usage: snap.sh <udid> <outdir> <fr|en> <dark|light> [display]     -> <outdir>/1-camera-dark.png … 5-help-dark.png
# display, iPhone Duo only: 1 = outer (closed), 3 = inner (open).  BOOT=45 for the first launch (Metro bundles the app).
u=$1 o=$2 l=$3 m=$4 d=$5 APP=fr.cameracasque.app
go() { curl -s "127.0.0.1:8099/tour?go=$1" >/dev/null; }
mkdir -p "$o"; go 1
xcrun simctl ui "$u" appearance "$m"; xcrun simctl terminate "$u" $APP 2>/dev/null; sleep 1
xcrun simctl launch "$u" $APP --initialUrl http://127.0.0.1:8082 -AppleLanguages "($l)" -AppleLocale "$([ "$l" = fr ] && echo fr_FR || echo en_GB)" >/dev/null
sleep "${BOOT:-15}"
i=1
for n in 1-camera 2-gallery 3-viewer 4-settings 5-help; do
  [ $i = 1 ] || { go $i; sleep 6; }
  xcrun simctl io "$u" screenshot ${d:+--display=$d} "$o/$n-$m.png" >/dev/null 2>&1 || echo "failed: $n"
  i=$((i + 1))
done
