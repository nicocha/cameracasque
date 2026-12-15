import { createContext, ReactNode, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, Platform, PlatformColor, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { router } from 'expo-router';
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { getLocales } from 'expo-localization';
import { SymbolView, SymbolViewProps } from 'expo-symbols';
import TcpSocket from 'react-native-tcp-socket';
import CameraTools from '../modules/camera-tools';
import { batteryLabel, Driver, freeLabel, EVENT, Option, NOTIFY, parseStatus, STATUS, v3 } from './camera';
import { v4 } from './camera4';
import { demo, startDemo, stopDemo } from './demo';
import { getLang, Lang, setLang, subscribe, t } from './i18n';

// Language: the phone's (French if it's set to French, English otherwise) unless chosen in Settings.
export type LangChoice = 'auto' | Lang;
const langFile = new File(Paths.document, 'language.txt');
const deviceLang = (): Lang => (getLocales()[0]?.languageCode === 'fr' ? 'fr' : 'en');
export function languageChoice(): LangChoice {
  try {
    const v = langFile.exists ? langFile.textSync().trim() : '';
    return v === 'fr' || v === 'en' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
export function chooseLanguage(c: LangChoice) {
  try {
    if (!langFile.exists) langFile.create();
    langFile.writeSync(c);
  } catch {} // not saved: still applies until the app restarts
  setLang(c === 'auto' ? deviceLang() : c);
}
const saved = languageChoice();
setLang(saved === 'auto' ? deviceLang() : saved);
/** Re-renders the calling screen when the language changes. */
export const useLang = () => useSyncExternalStore(subscribe, getLang);

const HEARTBEAT_MS = 10000;

// The camera's WiFi, read from it on each connection, so the app can join it next time. Before the first one, any
// network named CAMBOX… with the factory password (both models). In the app's own storage: it's only the camera's.
type Wifi = { ssid: string; password: string };
const wifiFile = new File(Paths.document, 'camera-wifi.json');
const DEFAULT_WIFI: Wifi = { ssid: 'CAMBOX', password: '12345678' };
const knownWifi = (): Wifi | null => {
  try {
    return wifiFile.exists ? JSON.parse(wifiFile.textSync()) : null;
  } catch {
    return null;
  }
};
const rememberWifi = (w: { ssid?: string; password?: string }) => {
  if (!w.ssid || !w.password) return;
  try {
    if (!wifiFile.exists) wifiFile.create();
    wifiFile.writeSync(JSON.stringify({ ssid: w.ssid, password: w.password }));
  } catch {}
};
const ALMOST_FULL_KB = 1024 ** 2; // 1 GB ≈ 10 min of 1080p
const FULL_KB = 100 * 1024;
const WARN_AGAIN_MS = 5 * 60_000; // the camera may repeat its low-battery event

// Alert + haptic, at most once per WARN_AGAIN_MS for the same title.
const lastWarn: Record<string, number> = {};
function warn(title: string, message: string) {
  if (Date.now() - (lastWarn[title] ?? 0) < WARN_AGAIN_MS) return;
  lastWarn[title] = Date.now();
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  Alert.alert(t(title), message);
}

type CameraState = {
  online: boolean | null;
  driver: Driver; // the model that answered; V3+ until one does
  model: string[];
  recording: boolean;
  battery: string;
  menu: Record<string, Option[]>;
  setRecording: (r: boolean) => void;
  /** Checks for the camera now instead of at the next heartbeat. */
  check: () => void;
  /** Demo mode: a simulated camera, until quit or a real one answers. */
  tryDemo: () => Promise<void>;
  quitDemo: () => void;
};

const Ctx = createContext<CameraState>({
  online: null,
  driver: v3,
  model: [],
  recording: false,
  battery: '—',
  menu: {},
  setRecording: () => {},
  check: () => {},
  tryDemo: async () => {},
  quitDemo: () => {},
});
export const useCamera = () => useContext(Ctx);

// The phone is on one camera's WiFi: ask both models, keep the one that answers. A real camera ends the demo.
const detect = async () => {
  const [a, b] = await Promise.all([v3.heartbeat(), v4.heartbeat()]);
  if (a || b) stopDemo();
  return a ? v3 : b ? v4 : (await demo.heartbeat()) ? demo : null;
};

export function CameraProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<boolean | null>(null);
  const [driver, setDriver] = useState<Driver>(v3);
  const [model, setModel] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [battery, setBattery] = useState('—');
  const [menu, setMenu] = useState<Record<string, Option[]>>({});
  const check = useRef(() => {});

  // V3+, like the original app: HTTP heartbeat + a TCP notification socket the camera expects to stay open
  // (without it the camera drops the WiFi client after a while). V4: heartbeat + recording state polled.
  // On each (re)connection: model, clock, battery, menu.
  useEffect(() => {
    let current: Driver | null = null;
    let sock: ReturnType<typeof TcpSocket.createConnection> | null = null;

    const openSocket = () => {
      sock = TcpSocket.createConnection(NOTIFY, () => {});
      sock.on('data', (data) => {
        const ev = parseStatus(String(data));
        if (ev[EVENT.status] === STATUS.recStarted || ev[EVENT.recTime] !== undefined) setRecording(true);
        if (ev[EVENT.status] === STATUS.recStopped) setRecording(false);
        if (ev[EVENT.status] === STATUS.batteryLow)
          warn('Batterie faible', t('Rechargez la caméra : elle va bientôt s’arrêter.'));
        if (ev[EVENT.battery] !== undefined && ev[EVENT.battery] !== -1) setBattery(batteryLabel(ev[EVENT.battery]));
      });
      sock.on('error', () => {});
      sock.on('close', () => {
        sock = null;
      });
    };

    const tick = async () => {
      // In demo mode, keep looking for a real camera.
      const d = current && current !== demo && (await current.heartbeat()) ? current : await detect();
      setOnline(!!d);
      if (d && d !== current) {
        setDriver(d);
        d.connect().then(
          (info) => {
            setModel(info.model);
            setBattery(info.battery);
            setMenu(info.menu);
            return d.wifi().then(rememberWifi);
          },
          () => {},
        );
      }
      if (d === v3 && !sock) openSocket();
      if (d?.isRecording) d.isRecording().then(setRecording, () => {});
      if (d !== v3) {
        sock?.destroy();
        sock = null;
      }
      if (!d) setRecording(false);
      current = d;
    };
    tick();
    check.current = tick;
    const id = setInterval(tick, HEARTBEAT_MS);
    return () => {
      clearInterval(id);
      sock?.destroy();
    };
  }, []);

  // SD card: checked when a recording starts (almost full) and ends (full: likely why it stopped).
  const wasRecording = useRef(false);
  useEffect(() => {
    if (recording === wasRecording.current) return;
    wasRecording.current = recording;
    driver.freeSpace?.().then(
      (kb) => {
        const msg = () =>
          t(
            'Il reste {free} sur la carte. Libérez de la place dans la Galerie ou formatez la carte dans les Réglages.',
            { free: t(freeLabel(kb)) },
          );
        if (!recording && kb < FULL_KB) warn('Carte SD pleine', msg());
        else if (recording && kb < ALMOST_FULL_KB) warn('Carte SD presque pleine', msg());
      },
      () => {},
    );
  }, [recording, driver]);

  return (
    <Ctx.Provider
      value={{
        online,
        driver,
        model,
        recording,
        battery,
        menu,
        setRecording,
        check: () => check.current(),
        tryDemo: () => startDemo().then(() => check.current()),
        quitDemo: () => {
          stopDemo();
          check.current();
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

// Values of the iOS semantic colors, light and dark: Android's palette, and screens that are always dark.
export const palette = {
  light: {
    bg: '#ffffff',
    label: '#000000',
    secondary: '#3c3c4399',
    fill: '#7676801f',
    tint: '#007aff',
    red: '#ff3b30',
  },
  dark: { bg: '#000000', label: '#ffffff', secondary: '#ebebf599', fill: '#7676803d', tint: '#0a84ff', red: '#ff453a' },
};
// iOS: the system colors themselves, which also follow Increase Contrast.
const system = Platform.OS === 'ios' && {
  bg: PlatformColor('systemBackground'),
  label: PlatformColor('label'),
  secondary: PlatformColor('secondaryLabel'),
  fill: PlatformColor('tertiarySystemFill'),
  tint: PlatformColor('link'),
  red: PlatformColor('systemRed'),
};
export const useColors = () => {
  const scheme = useColorScheme();
  return system || palette[scheme === 'dark' ? 'dark' : 'light'];
};

// iPhone Duo puts the tab bar and toolbar on the right side: on the outer display, and on the inner one in landscape
// (in portrait it keeps horizontal bars). They float over the content without changing the safe area, so screens
// reserve their width themselves. Only Duo's displays are this wide for their height (a regular iPhone is about
// 0.46, and this app is portrait-only there); 600 pt separates the outer display from the inner one.
const SIDE_BAR = 80;
export const sideBarWidth = (w: number, h: number) =>
  Platform.OS === 'ios' && Math.min(w, h) / Math.max(w, h) > 0.6 && (w < 600 || w > h) ? SIDE_BAR : 0;

/** A camera error in plain words: a request that times out or can't reach the camera means it isn't answering. */
export const errMsg = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  return /abort|network request failed|timed? ?out/i.test(m)
    ? t('La caméra ne répond pas. Vérifiez qu’elle est allumée et que le téléphone est connecté à son WiFi.')
    : t(m); // the drivers' messages are in French
};

/** "Caméra Casque 1.0.0 (8)": the store version and the build number EAS assigned. */
export const appVersion = `Caméra Casque ${nativeApplicationVersion ?? ''} (${nativeBuildVersion ?? '?'})`;

/** Equivalent of UIContentUnavailableConfiguration: symbol, title, explanation. */
export function Unavailable({
  symbol,
  title,
  message,
  dark,
  action,
  footer,
}: {
  symbol: SymbolViewProps['name'];
  title: string;
  message: string;
  dark?: boolean;
  action?: { label: string; onPress: () => void } | { label: string; onPress: () => void }[];
  footer?: string;
}) {
  const system = useColors();
  const c = dark ? palette.dark : system;
  return (
    <View style={[s.center, { backgroundColor: c.bg }]}>
      {/* Read as one element; the action stays a separate button for VoiceOver. */}
      <View style={s.group} accessible accessibilityLabel={`${title}. ${message}`}>
        <SymbolView name={symbol} size={48} tintColor={c.secondary} />
        <Text style={[s.title, { color: c.label }]}>{title}</Text>
        <Text style={[s.message, { color: c.secondary }]}>{message}</Text>
      </View>
      {[action ?? []].flat().map((a) => (
        <Pressable key={a.label} onPress={a.onPress} hitSlop={8} style={s.action} accessibilityRole="button">
          <Text style={[s.message, { color: c.tint }]}>{a.label}</Text>
        </Pressable>
      ))}
      {footer && <Text style={[s.footer, { color: c.secondary }]}>{footer}</Text>}
    </View>
  );
}

export function NotConnected({ dark }: { dark?: boolean }) {
  const { check, tryDemo } = useCamera();
  const [joining, setJoining] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const demoNow = () => {
    if (preparing) return;
    setPreparing(true);
    tryDemo().finally(() => setPreparing(false));
  };
  const join = async () => {
    const w = knownWifi();
    setJoining(true);
    try {
      await CameraTools!.join(w?.ssid ?? DEFAULT_WIFI.ssid, !w, w?.password ?? DEFAULT_WIFI.password);
      check();
    } catch {
      Alert.alert(
        t('Connexion impossible'),
        t('Rejoignez le réseau WiFi de la caméra dans les Réglages du téléphone.'),
      );
    } finally {
      setJoining(false);
    }
  };
  return (
    <Unavailable
      dark={dark}
      symbol={{ ios: 'wifi.slash', android: 'wifi_off' }}
      title={t('Caméra non connectée')}
      message={
        t('Rejoignez le réseau WiFi de la caméra dans les Réglages du téléphone.') +
        (Platform.OS === 'android' ? `\n\n${t('Si la connexion échoue, désactivez les données mobiles.')}` : '')
      }
      action={[
        ...(CameraTools?.canJoin
          ? [{ label: t(joining ? 'Connexion…' : 'Rejoindre le WiFi de la caméra'), onPress: () => !joining && join() }]
          : []),
        { label: t('Comment connecter la caméra'), onPress: () => router.push('/settings/help') },
        { label: t(preparing ? 'Préparation de la démo…' : 'Essayer sans caméra'), onPress: demoNow },
      ]}
      footer={appVersion}
    />
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  group: { alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700', marginTop: 12, textAlign: 'center' },
  message: { fontSize: 17, textAlign: 'center' },
  action: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
  footer: { fontSize: 12, marginTop: 24, opacity: 0.8 },
});
