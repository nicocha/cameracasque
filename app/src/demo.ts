import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { type CamFile, type Driver, settingsFor } from './camera';

// A camera without a camera: for trying the app, and for App Review. Bundled clips and photos (made for the store
// screenshots by store/tools/media), the V3+ settings, everything in memory. Nothing leaves the phone.
const VIDEOS = [
  [require('../assets/demo/kart-track.mp4'), require('../assets/demo/kart-track.jpg')],
  [require('../assets/demo/horse-meadow.mp4'), require('../assets/demo/horse-meadow.jpg')],
  [require('../assets/demo/ski-piste.mp4'), require('../assets/demo/ski-piste.jpg')],
];
const PHOTOS = [
  require('../assets/demo/bike-sunset.jpg'),
  require('../assets/demo/car-country.jpg'),
  require('../assets/demo/moto-coast.jpg'),
];

let on = false;
let recording = false;
let files: CamFile[] = [];
const values: Record<string, number> = {};

const uri = async (m: number) => {
  const [a] = await Asset.loadAsync(m);
  return a.localUri ?? a.uri;
};
const pad = (n: number) => String(n).padStart(2, '0');
// Camera-style name and time ("2026/12/14 09:30:00"), one item every 20 min before now.
const stamp = (i: number) => {
  const d = new Date(Date.now() - (VIDEOS.length + PHOTOS.length - i) * 20 * 60_000);
  const date = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return { time: `${date} ${time}`, base: `${date.replaceAll('/', '_')}_${time.replaceAll(':', '')}` };
};

/** Copies the bundled media to local files (needed by VLC and the video player), then answers as a camera. */
export async function startDemo() {
  const videos = await Promise.all(VIDEOS.map(([v, j]) => Promise.all([uri(v), uri(j)])));
  const photos = await Promise.all(PHOTOS.map(uri));
  demo.live.url = videos[0][0];
  // Each setting on its first option, like a fresh camera (Settings hides the ones without a value).
  for (const sec of settingsFor(false))
    for (const it of sec.items) if ('options' in it && it.options[0]) values[it.cmd] ??= it.options[0].value;
  files = [
    ...videos.map(([url, thumb], i) => ({ ...stamp(i), url, thumb, isVideo: true, ext: 'MP4' })),
    ...photos.map((url, i) => ({ ...stamp(VIDEOS.length + i), url, thumb: url, isVideo: false, ext: 'JPG' })),
  ].map(({ time, base, ext, ...f }) => ({
    ...f,
    time,
    name: `${base}.${ext}`,
    path: `demo/${base}.${ext}`,
    size: new File(f.url).size,
  }));
  on = true;
}
export const stopDemo = () => {
  on = false;
  recording = false;
};

export const demo: Driver = {
  name: 'Démo',
  heartbeat: async () => on,
  connect: async () => ({ model: [], battery: 'Pleine', menu: {} }),
  isRecording: async () => recording,
  // The first clip, looped, stands in for the live stream.
  live: { url: '', vlcOptions: ['--input-repeat=65535'], photo: true },
  prepareLive: async (cancelled) => !cancelled(),
  startRecording: async () => {
    recording = true;
  },
  stopRecording: async () => {
    recording = false;
  },
  snapshot: async () => {},
  files: async () => [...files],
  deleteFile: async (f) => {
    files = files.filter((x) => x.path !== f.path);
  },
  values: async () => ({ ...values }),
  apply: async (cmd, { par }) => {
    if (par !== undefined) values[cmd] = par;
  },
  wifi: async () => ({}), // nothing to remember for the next WiFi join
  sections: () => settingsFor(false),
  firmware: () => '—',
  label: () => 'Démo',
};
