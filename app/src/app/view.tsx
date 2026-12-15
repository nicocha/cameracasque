import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import * as Haptics from 'expo-haptics';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { CamFile, formatCamTime } from '../camera';
import {
  browsing,
  cachedThumb,
  canClip,
  setBrowsing,
  DENIED_MSG,
  photosAllowed,
  saveToPhotos,
  share,
  shareClip,
} from '../media';
import { locale, t } from '../i18n';
import { errMsg, sideBarWidth, useCamera, useLang } from '../shared';

// Always dark, like Photos' full-screen viewer and the Camera app: video letterboxing is black, so a light
// background around it left white bands above and below.
const V = { bg: '#000', label: '#fff', secondary: 'rgba(235, 235, 245, 0.6)' };
const mmss = (ms: number) => {
  const t = Math.round(ms / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const mo = (bytes: number) => t('{n} Mo', { n: (bytes / 1e6).toLocaleString(locale(), { maximumFractionDigits: 1 }) });

// Native player (AVPlayer / ExoPlayer), with its own controls. Not VLC: its OpenGL ES view stopped the whole app
// drawing when iPhone Duo moved the window to its other display. VLC stays for the live preview (RTSP, MJPEG).
// iPhone Duo opened or closed: the window moves to the other display. The app is backgrounded for a moment, so
// expo-video pauses the player, and the old AVPlayerViewController didn't come back on the new display (no picture,
// controls dead). Closing the phone can also fail the stream (crossed-out play icon). So each display gets a fresh
// view of the same player; a pause from the switch resumes, a failed stream reloads where it was.
const SWITCH_MS = 3000; // a pause or failure this close to a display switch comes from the switch
function Video({
  url,
  onDuration,
  onTime,
}: {
  url: string;
  onDuration: (ms: number) => void;
  onTime: (s: number) => void;
}) {
  const player = useVideoPlayer(url, (p) => {
    p.timeUpdateEventInterval = 1;
    p.play();
  });
  const { width, height } = useWindowDimensions();
  const at = useRef({ switched: 0, paused: 0, failed: 0, playing: true, time: 0 });
  const near = (t: number) => Date.now() - t < SWITCH_MS;
  const reload = () => {
    const a = at.current;
    a.failed = 0;
    player.replaceAsync(url).then(
      () => {
        player.currentTime = a.time;
        if (a.playing) player.play();
      },
      () => {},
    );
  };
  const recover = () => {
    const a = at.current;
    if (player.status === 'error' || near(a.failed)) reload();
    else if (a.playing && !player.playing && near(a.paused)) player.play();
  };
  useEventListener(player, 'sourceLoad', (e) => e.duration > 0 && onDuration(e.duration * 1000));
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (currentTime > 0) at.current.time = currentTime;
    onTime(currentTime);
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    const a = at.current;
    if (isPlaying) return void (a.playing = true);
    a.paused = Date.now();
    if (a.playing && near(a.switched)) player.play();
    else a.playing = false;
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status !== 'error') return;
    at.current.failed = Date.now();
    if (near(at.current.switched)) reload();
  });
  // Back in the foreground (the display switch backgrounds the app): a stream that failed meanwhile reloads.
  useEffect(() => {
    const sub = AppState.addEventListener(
      'change',
      (state) => state === 'active' && player.status === 'error' && reload(),
    );
    return () => sub.remove();
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps -- reload only reads refs and the player
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    at.current.switched = Date.now();
    recover();
    // Still stopped once the switch settled, without an error status: reload anyway.
    const t = setTimeout(() => at.current.playing && !player.playing && reload(), 1500);
    return () => clearTimeout(t);
  }, [width, height, player]); // eslint-disable-line react-hooks/exhaustive-deps -- on a display switch only
  return (
    <VideoView
      key={`${width}x${height}`}
      player={player}
      style={{ flex: 1 }}
      contentFit="contain"
      nativeControls
      allowsPictureInPicture={false}
    />
  );
}

// Swipe left/right through the Galerie's list, like Photos. Only the visible page plays a video
// (the camera serves one stream well); neighbours show their thumbnail.
export default function ViewerScreen() {
  useLang();
  const params = useLocalSearchParams<{ index: string }>();
  const router = useRouter();
  const { driver } = useCamera();
  const window = useWindowDimensions();
  const side = sideBarWidth(window.width, window.height);
  const width = window.width - side; // of a page
  const [files, setFiles] = useState<CamFile[]>(() => browsing.files);
  const [index, setIndex] = useState(() => Math.min(Number(params.index) || 0, Math.max(0, browsing.files.length - 1)));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  // The camera's file list has no duration: VLC reports it once a video loads; kept per file.
  const [durations, setDurations] = useState<Record<string, number>>({});
  const list = useRef<FlatList<CamFile>>(null);
  const pos = useRef(0); // playback position of the current video, in s: where a shared clip starts
  // The window resizes (iPhone Duo opened or closed, rotation): pages get the new width, but the scroll offset
  // keeps the old one and lands between two pages, so snap back to the current page.
  useEffect(() => {
    list.current?.scrollToOffset({ offset: width * index, animated: false });
  }, [width]); // eslint-disable-line react-hooks/exhaustive-deps -- only on resize; swiping already moves the offset
  const f = files[index];
  if (!f) return null;

  const keepDuration = (path: string) => (e: { duration?: number }) => {
    if (e.duration && e.duration > 0 && durations[path] !== e.duration)
      setDurations((d) => ({ ...d, [path]: e.duration! }));
  };

  const show = (i: number) => {
    if (i === index) return;
    setIndex(i);
    setStatus(null);
    pos.current = 0;
  };

  const save = async () => {
    if (!(await photosAllowed())) return setStatus(t(DENIED_MSG));
    setSaving(true);
    setStatus(t('Téléchargement…'));
    try {
      await saveToPhotos(f);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStatus(t('Enregistré dans Photos'));
    } catch (e) {
      setStatus(t('Échec du téléchargement : {error}', { error: errMsg(e) }));
    } finally {
      setSaving(false);
    }
  };

  const shareFile = async () => {
    setSaving(true);
    setStatus(t('Téléchargement…'));
    try {
      await share(f.name, f.url);
      setStatus(null);
    } catch (e) {
      setStatus(t('Échec du partage : {error}', { error: errMsg(e) }));
    } finally {
      setSaving(false);
    }
  };

  // A clip from where the video is: a 10-min file is too heavy to send, the moment worth sharing is short.
  const CLIPS = [30, 60];
  const clipLabel = (sec: number) =>
    t(sec < 60 ? 'Partager {n} s à partir d’ici' : 'Partager {n} min à partir d’ici', { n: sec < 60 ? sec : sec / 60 });
  const clipMenu = f.isVideo && canClip;
  const shareExtract = async (sec: number) => {
    setSaving(true);
    setStatus(t('Téléchargement…'));
    try {
      // Near the end (or ended), start earlier so the clip still lasts `sec`: past the end it would be empty.
      const total = (durations[f.path] ?? Infinity) / 1000;
      const start = Math.max(0, Math.floor(Math.min(pos.current, total - sec)));
      await shareClip(f, start, sec, () => setStatus(t('Découpage…')));
      setStatus(null);
    } catch (e) {
      setStatus(t('Échec du partage : {error}', { error: errMsg(e) }));
    } finally {
      setSaving(false);
    }
  };
  const chooseShare = () =>
    clipMenu
      ? Alert.alert(
          t('Partager'),
          undefined,
          [
            { text: t('Vidéo entière'), onPress: shareFile },
            ...CLIPS.map((sec) => ({ text: clipLabel(sec), onPress: () => shareExtract(sec) })),
          ],
          { cancelable: true },
        )
      : shareFile();

  // Stay in the viewer on the next item (the previous one if it was the last), like Photos.
  const remove = () =>
    driver.deleteFile(f).then(
      () => {
        const rest = files.filter((x) => x !== f);
        setBrowsing(rest);
        if (!rest.length) return router.back();
        setFiles(rest);
        setIndex(Math.min(index, rest.length - 1));
        setStatus(null);
      },
      (e) => setStatus(t('Échec de la suppression : {error}', { error: errMsg(e) })),
    );

  const confirmRemove = () =>
    Alert.alert(
      t(f.isVideo ? 'Supprimer la vidéo ?' : 'Supprimer la photo ?'),
      t('Elle sera effacée de la carte SD.'),
      [
        { text: t('Annuler'), style: 'cancel' },
        { text: t('Supprimer'), style: 'destructive', onPress: remove },
      ],
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: formatCamTime(f.time, locale()),
          headerTintColor: V.label,
          headerShadowVisible: false,
          headerTitleStyle: { color: V.label },
          headerStyle: { backgroundColor: V.bg }, // opaque black: the bar's glass edge showed as a light band
          contentStyle: { backgroundColor: V.bg },
          statusBarStyle: 'light',
          // Stack.Toolbar is iOS-only: Android gets its Close button here.
          headerLeft:
            Platform.OS === 'android'
              ? () => (
                  <Pressable
                    onPress={() => router.back()}
                    hitSlop={8}
                    style={s.androidBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t('Fermer')}
                  >
                    <SymbolView name={{ ios: 'xmark', android: 'close' }} size={24} tintColor={V.label} />
                  </Pressable>
                )
              : undefined,
        }}
      />
      {Platform.OS === 'ios' && (
        <>
          <Stack.Toolbar placement="left" tintColor={V.label}>
            {/* Standard Close button for a modal view (HIG › Toolbars: "Use the standard Back and Close buttons") */}
            <Stack.Toolbar.Button icon="xmark" onPress={() => router.back()} accessibilityLabel={t('Fermer')} />
          </Stack.Toolbar>
          {/* iOS: native bottom toolbar. Delete confirms through a native menu, like Photos. */}
          <Stack.Toolbar placement="bottom" tintColor={V.label}>
            {/* Both stay mounted and toggle `hidden`: the native toolbar doesn't pick up swapped children. */}
            <Stack.Toolbar.Button
              icon="square.and.arrow.up"
              hidden={clipMenu}
              onPress={shareFile}
              disabled={saving}
              accessibilityLabel={t('Partager')}
            />
            <Stack.Toolbar.Menu
              icon="square.and.arrow.up"
              hidden={!clipMenu}
              disabled={saving}
              accessibilityLabel={t('Partager')}
            >
              <Stack.Toolbar.MenuAction icon="film" onPress={shareFile}>
                {t('Vidéo entière')}
              </Stack.Toolbar.MenuAction>
              {CLIPS.map((sec) => (
                <Stack.Toolbar.MenuAction key={sec} icon="scissors" onPress={() => shareExtract(sec)}>
                  {clipLabel(sec)}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.Button
              icon="square.and.arrow.down"
              onPress={save}
              disabled={saving}
              accessibilityLabel={t('Enregistrer dans Photos')}
            />
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.Menu icon="trash" accessibilityLabel={t('Supprimer')}>
              <Stack.Toolbar.MenuAction icon="trash" destructive onPress={remove}>
                {t(f.isVideo ? 'Supprimer la vidéo' : 'Supprimer la photo')}
              </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
          </Stack.Toolbar>
        </>
      )}

      <SafeAreaView
        style={{ flex: 1, backgroundColor: V.bg, paddingRight: side }}
        edges={Platform.OS === 'ios' ? [] : ['bottom']}
      >
        <FlatList
          ref={list}
          style={{ flex: 1 }}
          data={files}
          keyExtractor={(x) => x.path}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          windowSize={3}
          extraData={index}
          onMomentumScrollEnd={(e) => show(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) => (
            <View style={{ width, flex: 1 }}>
              {item.isVideo && i === index ? (
                <Video
                  url={item.url}
                  onDuration={(ms) => keepDuration(item.path)({ duration: ms })}
                  onTime={(sec) => (pos.current = sec)}
                />
              ) : (
                <Image
                  source={{ uri: item.isVideo ? cachedThumb(item) : item.url }}
                  style={{ flex: 1 }}
                  resizeMode="contain"
                  accessibilityLabel={t(item.isVideo ? 'Vidéo, {date}' : 'Photo, {date}', {
                    date: formatCamTime(item.time, locale()),
                  })}
                />
              )}
            </View>
          )}
        />
        {/* Info bar, like Photos: file name, then grey metadata with symbols; progress replaces the metadata. */}
        <View style={[s.info, side ? { paddingBottom: 20 } : null]}>
          <Text style={[s.name, { color: V.label }]} numberOfLines={1}>
            {f.name}
          </Text>
          {status ? (
            <View style={s.meta} accessibilityLiveRegion="polite">
              {saving && <ActivityIndicator size="small" color={V.label} />}
              <Text style={[s.metaText, { color: V.secondary }]}>{status}</Text>
            </View>
          ) : (
            <View style={s.meta}>
              {f.isVideo && (
                <View
                  style={s.metaItem}
                  accessibilityLabel={
                    durations[f.path] ? t('Durée {d}', { d: mmss(durations[f.path]) }) : t('Durée inconnue')
                  }
                >
                  <SymbolView
                    name={{ ios: 'clock', android: 'schedule' }}
                    size={13 * window.fontScale}
                    tintColor={V.secondary}
                  />
                  <Text style={[s.metaText, s.tabular, { color: V.secondary }]}>
                    {durations[f.path] ? mmss(durations[f.path]) : '–:––'}
                  </Text>
                </View>
              )}
              <View style={s.metaItem}>
                <SymbolView
                  name={{ ios: 'internaldrive', android: 'sd_card' }}
                  size={13 * window.fontScale}
                  tintColor={V.secondary}
                />
                <Text style={[s.metaText, { color: V.secondary }]}>{mo(f.size)}</Text>
              </View>
              <Text style={[s.metaText, s.tabular, s.position, { color: V.secondary }]}>
                {t('{i} sur {n}', { i: index + 1, n: files.length })}
              </Text>
            </View>
          )}
        </View>
        {Platform.OS === 'android' && (
          <View style={s.androidBar}>
            <Pressable
              onPress={chooseShare}
              disabled={saving}
              style={s.androidBtn}
              accessibilityRole="button"
              accessibilityLabel={t('Partager')}
            >
              <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share' }} size={24} tintColor={V.label} />
            </Pressable>
            <Pressable
              onPress={save}
              disabled={saving}
              style={s.androidBtn}
              accessibilityRole="button"
              accessibilityLabel={t('Télécharger')}
            >
              <SymbolView name={{ ios: 'square.and.arrow.down', android: 'download' }} size={24} tintColor={V.label} />
            </Pressable>
            <Pressable
              onPress={confirmRemove}
              style={s.androidBtn}
              accessibilityRole="button"
              accessibilityLabel={t('Supprimer')}
            >
              <SymbolView name={{ ios: 'trash', android: 'delete' }} size={24} tintColor={V.label} />
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </>
  );
}

const s = StyleSheet.create({
  // Leaves room above the iOS bottom toolbar, which floats over the content (on the side on iPhone Duo).
  info: { gap: 4, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 96 : 12, paddingHorizontal: 20 },
  name: { fontSize: 15, fontWeight: '600' }, // Subheadline, emphasized
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, minHeight: 18 }, // wraps at large text sizes
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 13 }, // Footnote
  tabular: { fontVariant: ['tabular-nums'] },
  position: { marginLeft: 'auto' },
  androidBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 4 },
  androidBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
