import { Dimensions, NativeModules } from 'react-native';
type OrientationBridge = {
  lockToLandscapeLeft(): void | Promise<void>;
  lockToPortrait?(): void | Promise<void>;
  unlockAllOrientations(): void | Promise<void>;
};

// The host already includes react-native-orientation-locker's native module.
// The separate local debug app may instead provide its older debug bridge.
function orientationBridge(): OrientationBridge | undefined {
  return (NativeModules.Orientation ?? NativeModules.KazumiDebugOrientation) as
    | OrientationBridge
    | undefined;
}

// DisplayModeService serializes fullscreen requests across video routes. A
// rejected bridge request must not prevent the following exit from running.
let pendingOrientation: Promise<void> = Promise.resolve();
let orientationIntent = 0;
let landscapeRequested = false;
let cancelPortraitWait: (() => void) | undefined;
function changeOrientationIntent() {
  orientationIntent++;
  cancelPortraitWait?.();
  return orientationIntent;
}
function enqueueOrientation(operation: () => Promise<void>): Promise<void> {
  const request = pendingOrientation.then(operation);
  pendingOrientation = request.then(
    () => undefined,
    () => undefined,
  );
  return request;
}

export function lockPlayerLandscape(): Promise<void> {
  landscapeRequested = true;
  changeOrientationIntent();
  const bridge = orientationBridge();
  return enqueueOrientation(async () => {
    if (!bridge?.lockToLandscapeLeft) throw Error('当前环境不支持横屏方向控制');
    await bridge.lockToLandscapeLeft();
  });
}

export function unlockPlayerOrientations(): Promise<void> {
  landscapeRequested = false;
  changeOrientationIntent();
  const bridge = orientationBridge();
  return enqueueOrientation(async () => {
    await bridge?.unlockAllOrientations();
  });
}

/** Restore portrait on fullscreen exit, then allow normal device rotation.
 * The host's orientation API can return before its native layout has changed. */
export function restorePlayerPortrait(): Promise<void> {
  const needsFreshPortrait = landscapeRequested;
  landscapeRequested = false;
  const intent = changeOrientationIntent();
  const bridge = orientationBridge();
  return enqueueOrientation(async () => {
    if (intent !== orientationIntent) return;
    if (!bridge?.lockToPortrait) {
      await bridge?.unlockAllOrientations();
      throw Error('当前环境不支持恢复竖屏');
    }
    const isPortrait = (size: { width: number; height: number }) =>
      size.height >= size.width;
    let remove = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
      const unsubscribe = remove;
      remove = () => {};
      unsubscribe();
    };
    let cancelWait = () => {};
    const rotated = new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      };
      cancelWait = () => finish(false);
      cancelPortraitWait = cancelWait;
      // A previous landscape request can still be in the native UI queue.
      // A portrait size read before that rotation is not an acknowledgement.
      if (!needsFreshPortrait && isPortrait(Dimensions.get('window'))) {
        finish(true);
        return;
      }
      const subscription = Dimensions.addEventListener(
        'change',
        ({ window }) => {
          if (isPortrait(window)) finish(true);
        },
      );
      remove = () => subscription.remove();
      timer = setTimeout(() => finish(false), 1200);
    });
    try {
      await bridge.lockToPortrait();
      if (await rotated && intent === orientationIntent)
        await bridge.unlockAllOrientations();
    } finally {
      if (cancelPortraitWait === cancelWait) cancelPortraitWait = undefined;
      cleanup();
    }
  });
}
