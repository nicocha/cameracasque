import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ColorValue,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import * as Haptics from 'expo-haptics';
import { CamFile, dateRange, formatCamTime as formatDate, parseCamTime } from '../../../camera';
import { setBrowsing, DENIED_MSG, isImported, photosAllowed, saveToPhotos, share, videoThumb } from '../../../media';
import { locale, t } from '../../../i18n';
import { errMsg, NotConnected, sideBarWidth, Unavailable, useCamera, useColors, useLang } from '../../../shared';

// Singular and plural keys of i18n.ts, e.g. "{n} élément enregistré…" / "{n} éléments enregistrés…".
const plural = (n: number, one: string, many: string) => t(n > 1 ? many : one, { n });

const FILTERS = [
  { key: 'all', label: 'Tout', test: () => true },
  { key: 'video', label: 'Vidéos', test: (f: CamFile) => f.isVideo },
  { key: 'photo', label: 'Photos', test: (f: CamFile) => !f.isVideo },
  { key: 'new', label: 'Non importés', test: (f: CamFile) => !isImported(f) },
] as const;
type Filter = (typeof FILTERS)[number];

// Like Photos: oldest first, opens scrolled to the newest, title = period of the visible items.
export default function GalleryScreen() {
  useLang();
  const { online, driver, recording } = useCamera();
  const c = useColors();
  const window = useWindowDimensions();
  const side = sideBarWidth(window.width, window.height);
  const { width, height } = { width: window.width - side, height: window.height }; // of the grid, clear of the side bar
  const columns = width > 600 ? 5 : 3;
  const [files, setFiles] = useState<CamFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>(FILTERS[0]);
  // Progress or result of a batch action, shown as the title (in-UI feedback rather than alerts).
  const [status, setStatus] = useState<string | null>(null);
  const busy = status !== null && status.endsWith('…');
  const router = useRouter();

  const open = (f: CamFile) => {
    setBrowsing(shown);
    router.push({ pathname: '/view', params: { index: String(shown.indexOf(f)) } });
  };

  // Takes a while: on a V4 it first takes the camera out of preview mode (~7 s). The pull-to-refresh spinner
  // shows only when pulled: shown on focus, it pushed the grid down, which slid back up once loaded.
  const LOADING = t('Chargement…');
  const load = useCallback(
    async (pulled = false) => {
      setError(null);
      if (pulled) setRefreshing(true);
      else setStatus((st) => st ?? LOADING);
      try {
        const all = await driver.files();
        setFiles(all.sort((a, b) => a.time.localeCompare(b.time)));
      } catch (e) {
        setError(errMsg(e));
        setFiles(null); // a stale list would look up to date: show the error instead
      } finally {
        setRefreshing(false);
        setStatus((st) => (st === LOADING ? null : st));
      }
    },
    [driver, LOADING],
  );

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('auto');
      // Switching to playback mode would stop a recording in progress.
      if (online && !recording) load();
    }, [online, recording, load]),
  );

  const refresh = () => load(true);

  // Stable ref required by FlatList.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { item: CamFile }[] }) => {
    const times = viewableItems.map((v) => parseCamTime(v.item.time)).filter((d) => !isNaN(+d));
    if (times.length) setRange(dateRange(times[0], times[times.length - 1], locale()));
  }, []);

  const shown = (files ?? []).filter(filter.test);

  const exitSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const toggle = (f: CamFile) => {
    Haptics.selectionAsync();
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(f.path)) next.add(f.path);
      return next;
    });
  };

  const chosen = () => shown.filter((f) => selected.has(f.path));
  const allSelected = shown.length > 0 && shown.every((f) => selected.has(f.path));
  const toggleAll = () => {
    Haptics.selectionAsync();
    setSelected(new Set(allSelected ? [] : shown.map((f) => f.path)));
  };
  const chooseFilter = (f: Filter) => {
    Haptics.selectionAsync();
    setFilter(f);
    setSelected(new Set()); // nothing hidden stays selected
  };
  const flash = (msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(null), 2500);
  };

  // One file at a time: the camera's HTTP server copes with a single request, not bursts.
  const saveSelected = async () => {
    if (!(await photosAllowed())) return Alert.alert(t('Enregistrement impossible'), t(DENIED_MSG));
    const items = chosen();
    let failed = 0;
    for (const [i, f] of items.entries()) {
      setStatus(t('Enregistrement {i} sur {n}…', { i: i + 1, n: items.length }));
      await saveToPhotos(f).catch(() => failed++);
    }
    exitSelection();
    if (failed) {
      setStatus(null);
      Alert.alert(
        t('Enregistrement incomplet'),
        plural(failed, '{n} élément n’a pas pu être enregistré.', '{n} éléments n’ont pas pu être enregistrés.'),
      );
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      flash(plural(items.length, '{n} élément enregistré dans Photos', '{n} éléments enregistrés dans Photos'));
    }
  };

  const shareSelected = async () => {
    const [f] = chosen();
    setStatus(t('Préparation du partage…'));
    try {
      await share(f.name, f.url);
      setStatus(null);
    } catch (e) {
      setStatus(null);
      Alert.alert(t('Partage impossible'), errMsg(e));
    }
  };

  const removeSelected = async () => {
    const items = chosen();
    let failed = 0;
    for (const [i, f] of items.entries()) {
      setStatus(t('Suppression {i} sur {n}…', { i: i + 1, n: items.length }));
      await driver.deleteFile(f).catch(() => failed++);
    }
    setStatus(null);
    exitSelection();
    await load();
    if (failed)
      Alert.alert(
        t('Suppression incomplète'),
        plural(failed, '{n} élément n’a pas pu être supprimé.', '{n} éléments n’ont pas pu être supprimés.'),
      );
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  // No title without a camera (no bar at all on Android, level with the Camera tab); the early states restore it (the main view sets its own).
  const header = (
    <Stack.Screen
      options={{
        title: online ? t('Galerie') : '',
        headerLargeTitleEnabled: !!online,
        headerShown: !!online || Platform.OS === 'ios',
      }}
    />
  );
  if (!online)
    return (
      <>
        {header}
        <NotConnected />
      </>
    );
  if (recording)
    return (
      <>
        {header}
        <Unavailable
          symbol={{
            ios: 'record.circle',
            android: 'fiber_manual_record',
          }}
          title={t('Enregistrement en cours')}
          message={t('Arrêtez l’enregistrement dans l’onglet Caméra pour parcourir les fichiers.')}
        />
      </>
    );
  if (error && !files)
    return (
      <>
        {header}
        <Unavailable
          symbol={{ ios: 'exclamationmark.triangle', android: 'warning' }}
          title={t('Fichiers indisponibles')}
          message={error}
          action={{ label: t('Réessayer'), onPress: () => load() }}
        />
      </>
    );
  // Small title already: the grid's top inset follows the bar, so a large title collapsing as the files
  // arrive slid the first row up under it.
  if (!files)
    return (
      <>
        <Stack.Screen options={{ title: '', headerLargeTitleEnabled: false, headerShown: true }} />
        <View style={[s.center, { backgroundColor: c.bg }]}>
          <ActivityIndicator />
        </View>
      </>
    );

  const n = selected.size;
  const title =
    status ??
    (selecting
      ? n
        ? plural(n, '{n} sélectionné', '{n} sélectionnés') // short: the toolbar leaves little room
        : t('Sélectionner')
      : (range ?? t('Galerie')));

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerLargeTitleEnabled: false,
          // Stack.Toolbar is iOS-only: same actions as header buttons on Android.
          ...(Platform.OS === 'android' && {
            headerLeft: selecting
              ? () => (
                  <View style={s.headerIcons}>
                    <HeaderIcon
                      name="close"
                      label={t('Quitter la sélection')}
                      onPress={exitSelection}
                      color={c.label}
                    />
                    <HeaderIcon
                      name={allSelected ? 'deselect' : 'select_all'}
                      label={t(allSelected ? 'Tout désélectionner' : 'Tout sélectionner')}
                      onPress={toggleAll}
                      disabled={!shown.length || busy}
                      color={c.label}
                    />
                  </View>
                )
              : undefined,
            headerRight: () =>
              selecting ? (
                <View style={s.headerIcons}>
                  <HeaderIcon
                    name="share"
                    label={t('Partager')}
                    onPress={shareSelected}
                    disabled={n !== 1 || busy}
                    color={c.label}
                  />
                  <HeaderIcon
                    name="download"
                    label={t('Enregistrer dans la galerie')}
                    onPress={saveSelected}
                    disabled={!n || busy}
                    color={c.label}
                  />
                  <HeaderIcon
                    name="delete"
                    label={t('Supprimer')}
                    disabled={!n || busy}
                    color={c.label}
                    onPress={() =>
                      Alert.alert(
                        plural(n, 'Supprimer {n} élément ?', 'Supprimer {n} éléments ?'),
                        t('Ils seront effacés de la carte SD.'),
                        [
                          { text: t('Annuler'), style: 'cancel' },
                          { text: t('Supprimer'), style: 'destructive', onPress: removeSelected },
                        ],
                      )
                    }
                  />
                </View>
              ) : (
                <View style={s.headerIcons}>
                  {/* No menu on Android: each press moves to the next filter, named on the button. */}
                  <Pressable
                    onPress={() => chooseFilter(FILTERS[(FILTERS.indexOf(filter) + 1) % FILTERS.length])}
                    hitSlop={8}
                    style={s.headerText}
                    accessibilityRole="button"
                    accessibilityLabel={t('Filtrer : {filter}', { filter: t(filter.label) })}
                  >
                    <Text style={{ color: c.tint, fontSize: 16, fontWeight: '500' }}>{t(filter.label)}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setSelecting(true)}
                    disabled={!shown.length}
                    hitSlop={8}
                    style={s.headerText}
                    accessibilityRole="button"
                  >
                    <Text style={{ color: c.tint, fontSize: 16, fontWeight: '500' }}>{t('Sélectionner')}</Text>
                  </Pressable>
                </View>
              ),
          }),
        }}
      />
      {/* iOS only (on Android it would replace the header buttons above). Every item stays mounted and toggles
                `hidden`: the native toolbar doesn't pick up fragments or swapped children. */}
      {Platform.OS === 'ios' && (
        <>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              icon="xmark"
              hidden={!selecting}
              disabled={busy}
              onPress={exitSelection}
              accessibilityLabel={t('Quitter la sélection')}
            />
            <Stack.Toolbar.Button hidden={!selecting} disabled={!shown.length || busy} onPress={toggleAll}>
              {t(allSelected ? 'Tout désélectionner' : 'Tout sélectionner')}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Menu
              icon={
                filter === FILTERS[0] ? 'line.3.horizontal.decrease.circle' : 'line.3.horizontal.decrease.circle.fill'
              }
              hidden={selecting}
              accessibilityLabel={t('Filtrer : {filter}', { filter: t(filter.label) })}
            >
              {FILTERS.map((f) => (
                <Stack.Toolbar.MenuAction key={f.key} isOn={f === filter} onPress={() => chooseFilter(f)}>
                  {t(f.label)}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Button hidden={selecting} disabled={!shown.length} onPress={() => setSelecting(true)}>
              {t('Sélectionner')}
            </Stack.Toolbar.Button>
            <Stack.Toolbar.Button
              icon="square.and.arrow.up"
              hidden={!selecting}
              disabled={n !== 1 || busy}
              onPress={shareSelected}
              accessibilityLabel={t('Partager')}
              accessibilityHint={t('Un seul élément à la fois')}
            />
            <Stack.Toolbar.Button
              icon="square.and.arrow.down"
              hidden={!selecting}
              disabled={!n || busy}
              onPress={saveSelected}
              accessibilityLabel={t('Enregistrer dans Photos')}
            />
            <Stack.Toolbar.Menu
              icon="trash"
              hidden={!selecting}
              disabled={!n || busy}
              accessibilityLabel={t('Supprimer')}
            >
              <Stack.Toolbar.MenuAction icon="trash" destructive onPress={removeSelected}>
                {plural(n, 'Supprimer {n} élément', 'Supprimer {n} éléments')}
              </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
          </Stack.Toolbar>
        </>
      )}
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        data={shown}
        key={columns}
        numColumns={columns}
        keyExtractor={(f) => f.path}
        extraData={selected}
        onRefresh={selecting ? undefined : refresh}
        refreshing={refreshing}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        // Fixed square rows, so FlatList can open directly on the last (newest) row.
        getItemLayout={(_, index) => ({ length: width / columns, offset: (width / columns) * index, index })}
        // Start near the end only when the grid overflows the screen: a FlatList started at a row
        // it can't scroll to leaves the rows above it blank (seen on Android with 2 rows).
        initialScrollIndex={startRow(shown.length, columns, width, height)}
        contentContainerStyle={[{ paddingRight: side }, shown.length === 0 && { flex: 1 }]}
        ListEmptyComponent={
          <Unavailable
            symbol={{
              ios: 'photo.on.rectangle',
              android: 'photo_library',
            }}
            title={t('Aucun fichier')}
            message={
              files.length
                ? t('Aucun élément ne correspond à ce filtre.')
                : t('Les vidéos et photos enregistrées sur la carte SD apparaîtront ici.')
            }
          />
        }
        renderItem={({ item }) => {
          const isSelected = selected.has(item.path);
          const saved = isImported(item);
          return (
            <Pressable
              style={({ pressed }) => [
                { width: width / columns, padding: 1 },
                pressed && !selecting && { opacity: 0.6 },
              ]}
              onPress={() => (selecting ? toggle(item) : open(item))}
              onLongPress={() => {
                if (selecting) return;
                setSelecting(true);
                toggle(item);
              }}
              accessibilityRole="imagebutton"
              accessibilityState={selecting ? { selected: isSelected } : undefined}
              accessibilityLabel={
                t(item.isVideo ? 'Vidéo, {date}' : 'Photo, {date}', { date: formatDate(item.time, locale()) }) +
                (saved ? `, ${t('déjà dans Photos')}` : '')
              }
            >
              <Thumb file={item} background={c.fill} />
              {item.isVideo && (
                <View style={s.videoBadge}>
                  <SymbolView
                    name={{
                      ios: 'video.fill',
                      android: 'videocam',
                    }}
                    size={14}
                    tintColor="#fff"
                  />
                </View>
              )}
              {saved && (
                <View style={s.savedBadge}>
                  <SymbolView
                    name={{ ios: 'checkmark.icloud.fill', android: 'download_done' }}
                    size={14}
                    tintColor="#fff"
                  />
                </View>
              )}
              {isSelected && (
                <>
                  <View style={s.selectedTint} />
                  <View style={s.check}>
                    <SymbolView
                      name={{ ios: 'checkmark.circle.fill', android: 'check_circle' }}
                      size={22}
                      tintColor={c.tint}
                      type="palette"
                      colors={['#fff', c.tint]}
                    />
                  </View>
                </>
              )}
            </Pressable>
          );
        }}
      />
    </>
  );
}

const startRow = (count: number, columns: number, width: number, height: number) => {
  const rows = Math.ceil(count / columns);
  const visible = Math.floor(height / (width / columns));
  return rows > visible ? rows - visible + 1 : undefined;
};

// The camera's HTTP server drops some of the parallel thumbnail requests: retry a failed one twice, spaced out.
// No thumbnail URL (V4 videos): a frame is extracted from the video instead.
function Thumb({ file, background }: { file: CamFile; background: ColorValue }) {
  const [attempt, setAttempt] = useState(0);
  const [uri, setUri] = useState(file.thumb);
  useEffect(() => {
    if (!file.thumb && file.isVideo) videoThumb(file.url).then(setUri, () => {});
  }, [file]);
  return (
    <Image
      key={attempt}
      source={uri ? { uri } : undefined}
      style={[s.thumb, { backgroundColor: background }]}
      onError={() => attempt < 2 && setTimeout(() => setAttempt((a) => a + 1), 700 * (attempt + 1))}
    />
  );
}

function HeaderIcon({
  name,
  label,
  onPress,
  disabled,
  color,
}: {
  name: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color: ColorValue;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={[s.headerIcon, disabled && { opacity: 0.38 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <SymbolView name={{ ios: 'circle', android: name as never }} size={24} tintColor={color} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  headerIcons: { flexDirection: 'row' },
  headerIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  headerText: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  thumb: { aspectRatio: 1, width: '100%' },
  videoBadge: { position: 'absolute', left: 6, bottom: 6 },
  selectedTint: { position: 'absolute', top: 1, left: 1, right: 1, bottom: 1, backgroundColor: '#ffffff33' },
  check: { position: 'absolute', right: 6, bottom: 6 },
  savedBadge: { position: 'absolute', right: 6, top: 6 },
});
