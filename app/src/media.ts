import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as VideoThumbnails from 'expo-video-thumbnails';
import type { CamFile } from './camera';
import CameraTools from '../modules/camera-tools';

// Cameras without a thumbnail endpoint (V4): grab a frame from the video itself, one at a time
// since each one reads part of the file over the camera's WiFi. Kept for the session once extracted.
// A failure is forgotten so the next Galerie visit retries (the camera refuses files while busy), and an
// extraction that never answers stops holding up the others after THUMB_TIMEOUT_MS.
const THUMB_TIMEOUT_MS = 20_000;
const thumbs = new Map<string, Promise<string>>();
const done = new Map<string, string>();
let queue: Promise<unknown> = Promise.resolve();
export function videoThumb(url: string) {
  let p = thumbs.get(url);
  if (!p) {
    const timeout = () =>
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), THUMB_TIMEOUT_MS));
    p = queue
      .then(() => Promise.race([VideoThumbnails.getThumbnailAsync(url, { time: 1000, quality: 0.5 }), timeout()]))
      .then(
        (t) => {
          done.set(url, t.uri);
          return t.uri;
        },
        (e) => {
          thumbs.delete(url);
          throw e;
        },
      );
    queue = p.catch(() => {});
    thumbs.set(url, p);
  }
  return p;
}
/** The thumbnail URL if there is one, or the extracted frame once ready. */
export const cachedThumb = (f: CamFile) => f.thumb || done.get(f.url) || '';

/** The Galerie's current list, handed to the viewer so it can swipe through it (too big for route params). */
export const browsing: { files: CamFile[] } = { files: [] };
export const setBrowsing = (files: CamFile[]) => {
  browsing.files = files;
};

export const DENIED_MSG = 'Accès à Photos refusé. Autorisez-le dans Réglages > Caméra Casque.';

/** Add-only access is enough to save. */
export const photosAllowed = async () => (await MediaLibrary.requestPermissionsAsync(true)).granted;

async function download(name: string, url: string) {
  const dest = new File(new Directory(Paths.cache), name);
  if (dest.exists) dest.delete();
  if (url.startsWith('file:')) {
    new File(url).copy(dest); // demo media, already on the phone
    return dest;
  }
  return File.downloadFileAsync(url, dest);
}

// Files already saved to Photos from this phone, by name + size, marked in the Galerie. Kept across launches.
// ponytail: grows by one short line per saved file, never pruned; prune against the card's list if it ever matters
const importedFile = new File(Paths.document, 'imported.json');
const importKey = (f: CamFile) => `${f.name}|${f.size}`;
const imported = new Set<string>(
  (() => {
    try {
      return importedFile.exists ? (JSON.parse(importedFile.textSync()) as string[]) : [];
    } catch {
      return [];
    }
  })(),
);
export const isImported = (f: CamFile) => imported.has(importKey(f));
function markImported(f: CamFile) {
  imported.add(importKey(f));
  try {
    if (!importedFile.exists) importedFile.create();
    importedFile.writeSync(JSON.stringify([...imported]));
  } catch {} // not saved: the mark lasts until the app restarts
}

/** Downloads a camera file and adds it to Photos. Call photosAllowed() first. */
export async function saveToPhotos(file: CamFile) {
  const f = await download(file.name, file.url);
  try {
    await MediaLibrary.Asset.create(f.uri);
    markImported(file);
  } finally {
    f.delete();
  }
}

/** Downloads a camera file and opens the system share sheet. One file: expo-sharing shares a single URL. */
export async function share(name: string, url: string) {
  const f = await download(name, url);
  try {
    await Sharing.shareAsync(f.uri);
  } finally {
    f.delete();
  }
}

/** False in a build made before the native module: no clip option then. */
export const canClip = !!CameraTools;

/** Downloads a camera video, cuts `seconds` from `start` (s) without re-encoding (so it starts on the keyframe
 * before `start`), and opens the share sheet. `onCut` is called once the download is done. */
export async function shareClip(file: CamFile, start: number, seconds: number, onCut: () => void) {
  const f = await download(file.name, file.url);
  try {
    onCut();
    const clip = new File(await CameraTools!.trim(f.uri, start, start + seconds));
    try {
      await Sharing.shareAsync(clip.uri);
    } finally {
      clip.delete();
    }
  } finally {
    f.delete();
  }
}
