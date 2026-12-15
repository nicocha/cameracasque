import { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { t } from '../../i18n';
import { errMsg, palette, useCamera, useLang } from '../../shared';
import type { Driver } from '../../camera';

// cambox://do/record, cambox://do/stop, cambox://do/photo: for Shortcuts, Siri and the Action button, so a rider can
// start the camera without looking at the screen. Waits for the camera, acts once, then shows the Camera tab.
const WAIT_MS = 15_000; // the heartbeat runs every 10 s; joining the camera's WiFi takes a few more
type Run = (d: Driver, recording: boolean, setRecording: (r: boolean) => void) => Promise<unknown>;
const ACTIONS: Record<string, { label: string; run: Run }> = {
  record: {
    label: 'Démarrage de l’enregistrement…',
    run: async (d, recording, setRecording) => {
      if (recording || (await d.isRecording?.())) return setRecording(true);
      await d.startRecording();
      setRecording(true);
    },
  },
  stop: {
    label: 'Arrêt de l’enregistrement…',
    run: async (d, _, setRecording) => {
      await d.stopRecording();
      setRecording(false);
    },
  },
  photo: { label: 'Prise de la photo…', run: (d) => d.snapshot() },
};

export default function Shortcut() {
  useLang();
  const { action } = useLocalSearchParams<{ action: string }>();
  const { online, driver, recording, setRecording } = useCamera();
  const a = ACTIONS[action];
  const done = useRef(false);

  useEffect(() => {
    if (!a) return void router.replace('/');
    if (done.current || !online) return;
    done.current = true;
    a.run(driver, recording, setRecording).then(
      () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace('/');
      },
      (e) => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert(t('Action impossible'), errMsg(e));
        router.replace('/');
      },
    );
  }, [a, online, driver, recording, setRecording]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (done.current) return;
      done.current = true;
      Alert.alert(
        t('Caméra non connectée'),
        t('La caméra ne répond pas. Vérifiez qu’elle est allumée et que le téléphone est connecté à son WiFi.'),
      );
      router.replace('/');
    }, WAIT_MS);
    return () => clearTimeout(id);
  }, []);

  return (
    <View style={s.center}>
      <ActivityIndicator color="#fff" />
      {a && <Text style={s.label}>{t(a.label)}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: palette.dark.bg },
  label: { color: palette.dark.label, fontSize: 17 },
});
