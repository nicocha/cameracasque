import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { SymbolView, SymbolViewProps } from 'expo-symbols';
import { HELP_SHORTCUTS, HELP_V3, HELP_V4 } from '../../../help';
import { HELP_SHORTCUTS_EN, HELP_V3_EN, HELP_V4_EN } from '../../../help.en';
import { t } from '../../../i18n';
import { v4 } from '../../../camera4';
import { appVersion, sideBarWidth, useCamera, useColors, useLang } from '../../../shared';

const SITE = 'https://www.cameracasque.fr';

// One manual per family; the connected camera picks the first one shown.
const MODELS = [
  {
    key: 'v3',
    label: 'Cambox V3+',
    topics: { fr: [...HELP_V3, HELP_SHORTCUTS], en: [...HELP_V3_EN, HELP_SHORTCUTS_EN] },
    source: 'D’après le manuel d’utilisation Cambox V3+ (réf. 232023).',
  },
  {
    key: 'v4',
    label: 'Cambox V4',
    topics: { fr: [...HELP_V4, HELP_SHORTCUTS], en: [...HELP_V4_EN, HELP_SHORTCUTS_EN] },
    source: 'D’après les notices Cambox V4, V4+ et V4 Pro (2022 et 2024).',
  },
] as const;

export default function HelpScreen() {
  const lang = useLang();
  const c = useColors();
  const { driver } = useCamera();
  const [model, setModel] = useState(driver === v4 ? 1 : 0);
  const topics = MODELS[model].topics[lang];
  const source = t(MODELS[model].source);
  const window = useWindowDimensions();
  const side = sideBarWidth(window.width, window.height);
  return (
    <>
      <Stack.Screen options={{ title: t('Aide') }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[s.content, { paddingRight: 16 + side }]}
      >
        {/* iOS: the system segmented control. Android: the same choice drawn as Material-style segments. */}
        {Platform.OS === 'ios' ? (
          <Host matchContents={{ vertical: true }}>
            <Picker
              selection={model}
              onSelectionChange={(i: number) => setModel(i)}
              modifiers={[pickerStyle('segmented')]}
            >
              {MODELS.map((m, i) => (
                <SwiftText key={m.key} modifiers={[tag(i)]}>
                  {m.label}
                </SwiftText>
              ))}
            </Picker>
          </Host>
        ) : (
          <View style={[s.segments, { backgroundColor: c.fill }]} accessibilityRole="tablist">
            {MODELS.map((m, i) => (
              <Pressable
                key={m.key}
                onPress={() => setModel(i)}
                style={[s.segment, i === model && { backgroundColor: c.bg }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: i === model }}
              >
                <Text style={[s.segmentText, { color: c.label }, i === model && { fontWeight: '600' }]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {topics.map((t) => (
          <View key={t.title} style={s.topic}>
            <View style={s.heading} accessibilityRole="header">
              <SymbolView name={t.symbol as SymbolViewProps['name']} size={22 * window.fontScale} tintColor={c.tint} />
              <Text style={[s.title, { color: c.label }]}>{t.title}</Text>
            </View>
            {t.body.map((p) =>
              p.startsWith('• ') ? (
                <View key={p} style={s.bullet}>
                  <Text style={[s.body, { color: c.label }]}>•</Text>
                  <Text style={[s.body, { color: c.label, flex: 1 }]}>{p.slice(2)}</Text>
                </View>
              ) : (
                <Text key={p} style={[s.body, { color: c.label }]}>
                  {p}
                </Text>
              ),
            )}
            {t.note && (
              <View style={[s.note, { backgroundColor: c.fill }]}>
                <SymbolView
                  name={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }}
                  size={17}
                  tintColor="#ff9f0a"
                />
                <Text style={[s.noteText, { color: c.label }]}>{t.note}</Text>
              </View>
            )}
          </View>
        ))}
        <Text style={[s.source, { color: c.secondary }]}>{source}</Text>
        <View style={s.about}>
          <Text style={[s.source, { color: c.secondary }]}>{appVersion}</Text>
          <Pressable onPress={() => Linking.openURL(SITE)} hitSlop={12} accessibilityRole="link">
            <Text style={[s.link, { color: c.tint }]}>cameracasque.fr</Text>
          </Pressable>
        </View>
      </ScrollView>
    </>
  );
}

// iOS text styles: Title 3 semibold for headings, Body, Footnote.
const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, gap: 28 },
  // Android segments: a filled track with the selected segment raised.
  segments: { flexDirection: 'row', borderRadius: 12, padding: 2 },
  segment: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 15 },
  topic: { gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  title: { fontSize: 20, fontWeight: '600', flexShrink: 1 },
  body: { fontSize: 17, lineHeight: 22 },
  bullet: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
  note: { flexDirection: 'row', gap: 10, borderRadius: 12, padding: 12, marginTop: 4 },
  noteText: { fontSize: 15, lineHeight: 20, flex: 1 },
  source: { fontSize: 13, textAlign: 'center' },
  about: { alignItems: 'center', gap: 6 },
  link: { fontSize: 15 },
});
