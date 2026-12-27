/**
 * 📷 THE PLUGGED-IN CAMERA, FROM THE PAGE'S SIDE (specs 0012_papic/Camera_Bridge_USB_Any_Brand_Plan_2026-12-10.md, step I1;
 * the screen is the approved `photobooth_prints_and_shots_2026-12-27`, "With a plugged-in camera").
 *
 * The iPhone app's `SetnayanCamera` plugin (apps/mobile/ios/App/App/SetnayanCameraPlugin.swift) reads any camera on a
 * USB-C cable and says when a new photo is saved; this module finds the plugin, brings a photo's bytes over in slices and
 * holds the words. No plugin (a browser, an older app, Android for now) → `cameraCable()` is null and nothing is drawn.
 */

export const CAMERA_CABLE_PLUGIN = 'SetnayanCamera';

export type CableState = 'none' | 'opening' | 'ready' | 'wrong_mode' | 'denied' | 'lost';
const STATES: readonly CableState[] = ['none', 'opening', 'ready', 'wrong_mode', 'denied', 'lost'];

/** `coming` the camera has saved it, its bytes are on the way · `ready` they can be read · `failed` they will not come. */
export type CablePhoto = { id: string; stage: 'coming' | 'ready' | 'failed'; takenAtMs: number };
export type CableCamera = { state: CableState; name: string };

type CapacitorLike = {
  PluginHeaders?: { name?: string }[];
  nativePromise?: (plugin: string, method: string, options?: Record<string, unknown>) => Promise<unknown>;
  addListener?: (plugin: string, event: string, heard: (data: unknown) => void) => { remove: () => unknown };
};

export type CameraCable = {
  /** Look for a camera. Photos the page has not taken yet are said again, so a reload loses none. */
  start: (hear: { camera: (c: CableCamera) => void; photo: (p: CablePhoto) => void }) => () => void;
  read: (id: string) => Promise<Blob>;
  /** The photo is safe on this phone: the app may forget its copy. */
  drop: (id: string) => void;
  /** What the cable did and when — for the real-camera test. */
  report: () => Promise<string>;
};

export function cableCameraOf(data: unknown): CableCamera {
  const d = (data ?? {}) as { state?: unknown; name?: unknown };
  return { state: STATES.find((s) => s === d.state) ?? 'none', name: typeof d.name === 'string' ? d.name.trim() : '' };
}

export function cablePhotoOf(data: unknown): CablePhoto | null {
  const d = (data ?? {}) as { id?: unknown; stage?: unknown; takenAtMs?: unknown };
  if (typeof d.id !== 'string' || !d.id) return null;
  if (d.stage !== 'coming' && d.stage !== 'ready' && d.stage !== 'failed') return null;
  return { id: d.id, stage: d.stage, takenAtMs: typeof d.takenAtMs === 'number' && d.takenAtMs > 0 ? d.takenAtMs : Date.now() };
}

export function cameraCable(
  cap: CapacitorLike | null | undefined = typeof window === 'undefined' ? null : (window as unknown as { Capacitor?: CapacitorLike }).Capacitor,
): CameraCable | null {
  const call = cap?.nativePromise;
  const listen = cap?.addListener;
  if (!call || !listen || !cap.PluginHeaders?.some((h) => h.name === CAMERA_CABLE_PLUGIN)) return null;
  const ask = (method: string, options: Record<string, unknown> = {}) => call(CAMERA_CABLE_PLUGIN, method, options);
  return {
    start: ({ camera, photo }) => {
      const ears = [
        listen(CAMERA_CABLE_PLUGIN, 'camera', (d) => camera(cableCameraOf(d))),
        listen(CAMERA_CABLE_PLUGIN, 'photo', (d) => {
          const p = cablePhotoOf(d);
          if (p) photo(p);
        }),
      ];
      let live = true;
      ask('start').then(
        (d) => live && camera(cableCameraOf(d)),
        () => undefined,
      );
      return () => {
        live = false;
        for (const e of ears) void e.remove();
        void ask('stop').catch(() => undefined);
      };
    },
    read: async (id) => {
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let at = 0;
      for (;;) {
        const got = (await ask('read', { id, offset: at })) as { data?: unknown; size?: unknown } | null;
        const bin = atob(typeof got?.data === 'string' ? got.data : '');
        const size = typeof got?.size === 'number' ? got.size : 0;
        if (bin.length === 0) break;
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        parts.push(bytes);
        at += bytes.length;
        if (at >= size) return new Blob(parts, { type: 'image/jpeg' });
      }
      // Short of its size: half a photo is not a photo.
      throw new Error('cut_short');
    },
    drop: (id) => void ask('drop', { id }).catch(() => undefined),
    report: async () => {
      const got = (await ask('report')) as { text?: unknown } | null;
      return typeof got?.text === 'string' ? got.text : '';
    },
  };
}

/** The strip over the picture: the camera's name, and one plain line. Null = no camera on the cable, nothing drawn. */
export function cableWords({ state, name }: CableCamera): { tone: 'ok' | 'quiet' | 'warn'; title: string; line: string } | null {
  const camera = name || 'Your camera';
  if (state === 'ready') return { tone: 'ok', title: camera, line: 'Connected · shoot with the camera' };
  if (state === 'opening') return { tone: 'quiet', title: camera, line: 'Connecting. Wait a moment before you shoot.' };
  if (state === 'lost') return { tone: 'warn', title: 'Camera disconnected', line: 'Plug it back in, or shoot with this phone.' };
  if (state === 'wrong_mode') return { tone: 'warn', title: `${camera} isn’t sending photos`, line: 'Change its USB setting. Tap ⓘ to see which.' };
  if (state === 'denied') return { tone: 'warn', title: 'Setnayan can’t open your camera', line: 'Allow the camera for Setnayan in Settings, then plug it in again.' };
  return null;
}

/** The one setting each brand needs (plan §5). ⚠ The words on each body are confirmed in the real-camera test. */
export const CABLE_SETTINGS: readonly { brand: string; setting: string }[] = [
  { brand: 'Canon', setting: 'Wi-Fi off' },
  { brand: 'Nikon', setting: 'USB: MTP/PTP' },
  { brand: 'Sony', setting: 'USB: PC Remote' },
  { brand: 'Fujifilm', setting: 'USB tether shooting auto' },
  { brand: 'Panasonic', setting: 'USB: PC (Tether)' },
];
