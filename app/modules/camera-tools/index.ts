import { requireOptionalNativeModule } from 'expo';

type CameraTools = {
  /** False below Android 10 (no app-initiated WiFi join): the user joins from Android's settings. */
  canJoin: boolean;
  /** Joins the camera's WiFi (`ssid`, or any network whose name starts with it when `prefix`). Android also routes
   * the app's traffic to it, though it has no internet. Resolves once asked: iOS doesn't tell whether it worked. */
  join(ssid: string, prefix: boolean, password: string): Promise<void>;
  /** Cuts [start, end] (s) out of a local video without re-encoding; returns the new file's URL (to delete). */
  trim(uri: string, start: number, end: number): Promise<string>;
};

/** Null on web and in a build made before this module existed. */
export default requireOptionalNativeModule<CameraTools>('CameraTools');
