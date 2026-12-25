#!/bin/bash
# Screenshots the 5 screens on a booted Android emulator, with tour.py applied, media/democam.mjs and Metro (port 8082) running.
# Install the app with "adb install -g" (grants its permissions).
# Usage: snap-android.sh <serial> <outdir> <fr|en>     -> <outdir>/1-camera.png … 5-help.png     BOOT=45 for the first launch
a() { "$HOME/Library/Android/sdk/platform-tools/adb" -s "$S" "$@"; }
S=$1 o=$2 l=$3 APP=fr.cameracasque.app
go() { curl -s "127.0.0.1:8099/tour?go=$1" >/dev/null; }
mkdir -p "$o"; go 1
for p in 8082 8099 8192 3333; do a reverse tcp:$p tcp:$p >/dev/null; done
a shell cmd uimode night yes >/dev/null; a shell settings put global sysui_demo_allowed 1
for c in enter "clock -e hhmm 0941" "notifications -e visible false" "battery -e level 100 -e plugged false" "network -e fully true -e wifi show -e level 4 -e mobile hide -e airplane hide -e satellite hide" "status -e location hide -e alarm hide -e bluetooth hide"; do
  a shell am broadcast -a com.android.systemui.demo -e command $c >/dev/null
done
a shell am force-stop $APP
echo '<map><boolean name="isOnboardingFinished" value="true" /><boolean name="showFab" value="false" /><boolean name="showsAtLaunch" value="false" /></map>' |
  a shell "run-as $APP sh -c 'mkdir -p shared_prefs; cat > shared_prefs/expo.modules.devmenu.sharedpreferences.xml'"  # hides the dev menu
a shell cmd locale set-app-locales $APP --locales "$([ "$l" = fr ] && echo fr-FR || echo en-GB)"
a shell am start -a android.intent.action.VIEW -d "'exp+cameracasque://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8082'" $APP >/dev/null
sleep "${BOOT:-15}"
i=1
for n in 1-camera 2-gallery 3-viewer 4-settings 5-help; do
  [ $i = 1 ] || { go $i; sleep 4; }
  a exec-out screencap -p > "$o/$n.png" || echo "failed: $n"
  i=$((i + 1))
done
