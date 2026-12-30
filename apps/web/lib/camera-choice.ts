/**
 * 📷 WHICH CAMERA A COMPUTER USES — the names and the rules behind the supplier scanner's "Choose camera" (owner
 * 30 Dec 2026, "Approve the drawing"; specs `prototypes/choose_camera_2026-12-30`). Pure: the browser is asked elsewhere.
 * 🔒 camera-choice.test.ts
 */
export type CameraDevice = { id: string; label: string };

/**
 * A camera's name in the list. The Mac's own is said plainly. A phone used as the Mac's camera arrives under the PHONE's
 * name ("Maria Camera"), with nothing that says iPhone, so that name is shown as it is — never guessed at.
 */
export function cameraLabel(raw: string): string {
  // Chrome adds the USB numbers: "HD Webcam (046d:0825)".
  const name = raw.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim();
  if (/macbook/i.test(name)) return 'MacBook camera';
  if (/^facetime\b/i.test(name)) return 'Mac camera';
  if (name.toLowerCase() === 'iphone camera') return 'iPhone camera';
  return name;
}

/**
 * The cameras to offer. One with no id or no name is left out (the browser gives neither before the camera is allowed),
 * and so is Desk View, the Mac's second picture of the same phone, pointed down at the table.
 */
export function cameraDevices(all: readonly { kind: string; deviceId: string; label: string }[]): CameraDevice[] {
  return all
    .filter((d) => d.kind === 'videoinput' && d.deviceId && d.label && !/desk view/i.test(d.label))
    .map((d) => ({ id: d.deviceId, label: cameraLabel(d.label) }));
}

/** The line when the chosen camera went away and another took over. */
export function cameraGoneWords(gone: string, now: string | null): { title: string; line: string } {
  return {
    title: `${gone} disconnected`,
    line: `${now ? `Using the ${now}. ` : ''}Pick it again when it’s back.`,
  };
}

/**
 * Open the camera somebody chose; when it is not there any more, open the browser's own pick and say so (`onGone`).
 * A refused permission is not a missing camera: it is thrown, and the scanner says "No camera access" as before.
 */
export async function openChosenCamera<S>(id: string | null, ask: (id: string | null) => Promise<S>, onGone: () => void): Promise<S> {
  if (!id) return ask(null);
  try {
    return await ask(id);
  } catch (err) {
    if ((err as { name?: unknown } | null)?.name === 'NotAllowedError') throw err;
    const other = await ask(null);
    onGone();
    return other;
  }
}

const KEY = 'setnayan.scanner-camera';

/** This computer's last choice. A browser that keeps nothing simply starts on its own pick. */
export function rememberedCamera(): CameraDevice | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<CameraDevice> | null;
    return typeof saved?.id === 'string' && typeof saved.label === 'string' ? { id: saved.id, label: saved.label } : null;
  } catch {
    return null;
  }
}

export function rememberCamera(camera: CameraDevice): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(camera));
  } catch {
    // Storage is off: the choice lasts while the scanner is open.
  }
}
